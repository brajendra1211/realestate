"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import type { Place, PlaceSuggestion } from "@/lib/places";

type Box = HTMLInputElement | HTMLTextAreaElement;

const POINT = "placePoint";

/** Put one in a form whose server code uses the map point of the chosen address. */
export function PlacePoint() {
  // No value / defaultValue: React would write it back on a re-render and wipe the chosen point.
  return <input type="hidden" name={POINT} />;
}

/** Types into a box from code, so that React-controlled boxes notice it too. */
function write(box: Box, value: string) {
  const proto = box instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(box, value);
  box.dispatchEvent(new Event("input", { bubbles: true }));
}

function boxNamed(form: HTMLFormElement | null, name: string) {
  const el = form?.elements.namedItem(name);
  return el instanceof HTMLInputElement && (el.type !== "hidden" || name === POINT) ? el : null;
}

async function ask<T>(params: Record<string, string>): Promise<T | null> {
  try {
    const response = await fetch(`/api/places?${new URLSearchParams(params)}`);
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/**
 * An address box with Google's suggestions under it. Choosing one also fills the form's city and area boxes (by their
 * names) and its pin code, and remembers the map point in <PlacePoint />. With `rows` it is a textarea.
 * `whole` keeps the full address in this box; without it only the place's own name (an area or a society).
 */
export function PlaceInput({
  whole,
  city = "city",
  area = "locality",
  near,
  rows,
  onPlace,
  foundText = "Location found. Add the flat, house or shop number if it is missing.",
  ...rest
}: {
  name: string;
  id?: string;
  whole?: boolean;
  city?: string;
  area?: string;
  /** The city to search in, when the form has no city box. */
  near?: string;
  rows?: number;
  /** The chosen place, after the boxes are filled, with the name it has in the list. */
  onPlace?: (place: Place, name: string) => void;
  foundText?: string;
  required?: boolean;
  placeholder?: string;
  defaultValue?: string;
  className?: string;
}) {
  const box = useRef<Box | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const call = useRef(0);
  // The boxes the choice filled, and the words put there. The point is only right while they still say so.
  const chosen = useRef<[Box, string][]>([]);
  const [list, setList] = useState<PlaceSuggestion[]>([]);
  const [active, setActive] = useState(-1);
  const [done, setDone] = useState(false);
  const listId = useId();

  useEffect(() => {
    const form = box.current?.form;
    if (!form) return;
    const onInput = () => {
      if (chosen.current.every(([el, words]) => el.value.includes(words))) return;
      chosen.current = [];
      setDone(false);
      const point = boxNamed(form, POINT);
      if (point) point.value = "";
    };
    form.addEventListener("input", onInput);
    return () => {
      form.removeEventListener("input", onInput);
      clearTimeout(timer.current);
    };
  }, []);

  function close() {
    clearTimeout(timer.current);
    call.current += 1;
    setList([]);
    setActive(-1);
  }

  function onChange(event: React.ChangeEvent<Box>) {
    if (!event.nativeEvent.isTrusted) return; // filled by a choice, not typed
    const q = event.target.value.trim();
    if (q.length < 3 || chosen.current.length > 0) return close();
    clearTimeout(timer.current);
    const id = ++call.current;
    timer.current = setTimeout(async () => {
      const cityBox = box.current?.form?.elements.namedItem(city);
      // A city an earlier choice filled in does not limit the next search.
      const typedCity = cityBox instanceof HTMLInputElement && cityBox.value !== cityBox.dataset.filled ? cityBox.value : "";
      const found = await ask<PlaceSuggestion[]>({ q, city: near ?? typedCity });
      if (id !== call.current) return;
      setList(found ?? []);
      setActive(-1);
    }, 300);
  }

  async function choose(s: PlaceSuggestion) {
    const el = box.current;
    if (!el) return;
    close();
    write(el, whole && s.secondary ? `${s.main}, ${s.secondary}` : s.main);
    chosen.current = [[el, s.main]];
    const place = await ask<Place>({ id: s.id });
    if (!place || !el.value.includes(s.main)) return;

    const fill = (name: string, words: string) => {
      const other = boxNamed(el.form, name);
      if (!other || other === el || (!words && other.value !== other.dataset.filled)) return;
      write(other, words);
      other.dataset.filled = words;
      chosen.current.push([other, words]);
    };
    fill(city, place.city);
    fill(area, place.area);
    if (place.pincode) {
      const pin = el.form?.querySelector<HTMLInputElement>('input[data-field="td_pinCode"]');
      if (pin) write(pin, place.pincode);
      if (whole && !el.value.includes(place.pincode)) write(el, `${el.value} ${place.pincode}`);
    }
    const point = boxNamed(el.form, POINT);
    if (point) point.value = `${place.latitude},${place.longitude}`;
    setDone(true);
    onPlace?.(place, s.main);
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (list.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const n = list.length;
      setActive((i) => (event.key === "ArrowDown" ? (i + 1) % n : (i <= 0 ? n : i) - 1));
    } else if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      choose(list[active]);
    } else if (event.key === "Escape") {
      close();
    }
  }

  const props = {
    ...rest,
    onChange,
    onKeyDown,
    onBlur: close,
    autoComplete: "off",
    role: "combobox",
    "aria-expanded": list.length > 0,
    "aria-controls": listId,
    "aria-autocomplete": "list" as const,
    "aria-activedescendant": active >= 0 ? `${listId}-${active}` : undefined,
  };
  const ref = (el: Box | null) => {
    box.current = el;
  };

  return (
    <>
      <span className="relative block">
        {rows ? <textarea ref={ref} rows={rows} {...props} /> : <input ref={ref} type="text" {...props} />}
        {list.length > 0 && (
          <span className="absolute inset-x-0 top-full z-40 mt-1 block overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-lg">
            <span id={listId} role="listbox" aria-label="Address suggestions" className="block">
              {list.map((s, i) => (
                <span
                  key={s.id}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  // Keeps the box focused, so its blur does not close the list before the click lands.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.preventDefault();
                    choose(s);
                  }}
                  className={`flex cursor-pointer items-start gap-2.5 px-3 py-2.5 hover:bg-brand-50 ${i === active ? "bg-brand-50" : ""}`}
                >
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-ink">{s.main}</span>
                    {s.secondary && <span className="block text-xs font-normal text-slate-500">{s.secondary}</span>}
                  </span>
                </span>
              ))}
            </span>
            {/* Google's rule: this name, unchanged and at least 12px, next to its suggestions. */}
            <span translate="no" className="block border-t border-slate-100 px-3 py-1.5 text-right text-xs font-normal text-slate-500">
              Google Maps
            </span>
          </span>
        )}
      </span>
      {whole && done && (
        <span className="mt-1 block text-xs font-medium text-emerald-700">{foundText}</span>
      )}
    </>
  );
}
