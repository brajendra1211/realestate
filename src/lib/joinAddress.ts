/** The one address that is saved: what was typed by hand (flat, floor, tower), then the location chosen from the map. */
export function joinAddress(typed: unknown, location: unknown): string {
  const own = String(typed ?? "").trim().replace(/[\s,]+$/, "");
  const place = String(location ?? "").trim();
  if (!own || !place) return own || place;
  return own.toLowerCase().includes(place.toLowerCase()) ? own : `${own}, ${place}`;
}
