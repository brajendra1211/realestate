"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { amountInWords } from "@/lib/amountInWords";

/** An amount box that writes what is typed in words underneath: 10000 → "Ten Thousand Rupees". */
export default function MoneyInput({ onChange, ...props }: ComponentProps<"input">) {
  const [typed, setTyped] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  // A form reset (after a server action) empties the box, so the words go back with it.
  useEffect(() => {
    const form = ref.current?.form;
    const reset = () => setTyped(null);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, []);
  const words = amountInWords(Number(props.value ?? typed ?? props.defaultValue ?? ""));
  return (
    <>
      <input
        {...props}
        ref={ref}
        onChange={(e) => {
          setTyped(e.target.value);
          onChange?.(e);
        }}
      />
      {words && <span className="mt-1 block text-xs font-medium text-slate-500">{words}</span>}
    </>
  );
}
