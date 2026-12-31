"use client";

import { useRef, useState } from "react";
import { PlaceInput, PlacePoint } from "@/components/forms/PlaceInput";
import type { Place } from "@/lib/places";

/**
 * A property's address in two boxes: `location`, searched on Google, and `address`, typed by hand (flat, floor, tower).
 * City and area come from the location. The city is asked only when nothing was chosen from the list.
 * Save `address` through joinAddress.
 */
export function PropertyAddress({
  near,
  defaultCity,
  defaultLocality,
  defaultAddress,
  addressRequired = true,
  onPlace,
  inputClass,
  labelClass,
}: {
  /** The city, when it is already known: it is then not asked, and the search stays there. */
  near?: string;
  defaultCity?: string;
  defaultLocality?: string;
  defaultAddress?: string;
  addressRequired?: boolean;
  /** The chosen place, or null once other words are typed. */
  onPlace?: (place: Place | null) => void;
  inputClass: string;
  labelClass: string;
}) {
  const [askCity, setAskCity] = useState(false);
  const cityBox = useRef<HTMLInputElement>(null);
  const areaBox = useRef<HTMLInputElement>(null);
  const firstPart = (text: string) => text.split(",")[0].trim();

  function onTyped(event: React.InputEvent<HTMLDivElement>) {
    const box = event.target as HTMLInputElement;
    const point = box.form?.elements.namedItem("placePoint");
    // Still the chosen place (words were only added), or filled in by code.
    if (!event.nativeEvent.isTrusted || (point instanceof HTMLInputElement && point.value)) return;
    if (cityBox.current && !askCity) cityBox.current.value = "";
    if (areaBox.current) areaBox.current.value = firstPart(box.value);
    onPlace?.(null);
  }

  return (
    <>
      <div>
        <div onInput={onTyped}>
          <label className={labelClass}>
            Property location
            <PlaceInput
              name="location"
              whole
              required
              near={near}
              defaultValue={[defaultLocality, defaultCity].filter(Boolean).join(", ") || undefined}
              placeholder="Search the society, sector or area"
              foundText="Location found."
              className={inputClass}
              onPlace={(place, name) => {
                if (areaBox.current && !place.area) areaBox.current.value = name === place.city ? "" : name;
                onPlace?.(place);
              }}
            />
          </label>
        </div>
        <PlacePoint />
        <input ref={areaBox} name="locality" defaultValue={defaultLocality} className="hidden" />
        {!near && (
          <label className={askCity ? `mt-3 block ${labelClass}` : "sr-only"}>
            City (choose the location from the list, or type its city here)
            <input
              ref={cityBox}
              name="city"
              required
              tabIndex={askCity ? 0 : -1}
              defaultValue={defaultCity}
              onInvalid={() => setAskCity(true)}
              className={inputClass}
            />
          </label>
        )}
      </div>
      <div>
        <label className={labelClass}>
          Full address
          <textarea
            name="address"
            required={addressRequired}
            rows={2}
            defaultValue={defaultAddress}
            placeholder="Flat / house no., floor, tower, street, landmark"
            className={inputClass}
          />
        </label>
      </div>
    </>
  );
}
