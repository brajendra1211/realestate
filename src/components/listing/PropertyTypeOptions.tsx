import { PROPERTY_TYPE_SECTIONS } from "@/lib/format";

/**
 * The <option>s of a property type <select>, under Residential and Commercial headings.
 * `only` limits the choices; `current` keeps an older COMMERCIAL_PLOT listing on its own value while editing.
 */
export function PropertyTypeOptions({ only, current }: { only?: (type: string) => boolean; current?: string }) {
  return PROPERTY_TYPE_SECTIONS.map((section) => {
    const types = section.types.filter(([v]) => !only || only(v));
    if (types.length === 0) return null;
    return (
      <optgroup key={section.label} label={section.label}>
        {types.map(([v, label]) => {
          const value = v === "PLOT" && current === "COMMERCIAL_PLOT" ? current : v;
          return (
            <option key={v} value={value}>
              {label}
            </option>
          );
        })}
      </optgroup>
    );
  });
}
