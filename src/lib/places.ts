import { prisma } from "@/lib/prisma";

// Address suggestions while typing (Google Places), and the map point, city, area and pin code of the one chosen
// (Google Geocoding: its point may stay on the person's own record, a Places point only for 30 days).
// Without GOOGLE_MAPS_API_KEY, or when Google refuses, there are no suggestions and every form is a plain text box.

export type PlaceSuggestion = { id: string; main: string; secondary: string };
export type Place = {
  city: string;
  /** Our own city row with this name, for forms that pick the city from a list. */
  cityId: string | null;
  area: string;
  pincode: string;
  latitude: number;
  longitude: number;
};

async function askGoogle(url: string, init?: RequestInit) {
  try {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(5000) });
    const data = await response.json();
    const problem = data.error?.message ?? data.error_message;
    if (!response.ok || problem) {
      console.error("Google address lookup refused:", response.status, problem ?? "");
      return null;
    }
    return data;
  } catch (error) {
    console.error("Google address lookup failed:", error instanceof Error ? error.name : "unknown");
    return null;
  }
}

export async function suggestPlaces(typed: string, city = ""): Promise<PlaceSuggestion[]> {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  const text = typed.trim().slice(0, 200);
  if (!key || text.length < 3) return [];
  const near = city.trim().slice(0, 80);
  const data = await askGoogle("https://places.googleapis.com/v1/places:autocomplete", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key },
    body: JSON.stringify({
      input: near && !text.toLowerCase().includes(near.toLowerCase()) ? `${text}, ${near}` : text,
      inputOffset: text.length, // the person is still typing here, not after the city
      includedRegionCodes: ["in"],
      languageCode: "en",
    }),
  });
  type Prediction = { placeId?: string; structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } } };
  const found = (data?.suggestions ?? []) as { placePrediction?: Prediction }[];
  return found.flatMap(({ placePrediction: p }) => {
    const main = p?.structuredFormat?.mainText?.text;
    if (!p?.placeId || !main) return [];
    return [{ id: p.placeId, main, secondary: (p.structuredFormat?.secondaryText?.text ?? "").replace(/,?\s*India$/, "") }];
  });
}

export async function findPlace(id: string): Promise<Place | null> {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key || !/^[\w-]{10,500}$/.test(id)) return null;
  const data = await askGoogle(`https://maps.googleapis.com/maps/api/geocode/json?place_id=${id}&language=en&key=${key}`);
  const result = data?.results?.[0];
  const at = result?.geometry?.location;
  if (!at) return null;

  const parts = (result.address_components ?? []) as { long_name: string; types: string[] }[];
  const part = (...types: string[]) => types.map((t) => parts.find((p) => p.types.includes(t))?.long_name).find(Boolean) ?? "";
  // A village has no "locality" of its own: level 3 is the district in India, level 2 the division above it.
  const city = part("locality", "administrative_area_level_3", "administrative_area_level_2");
  const known = city
    ? await prisma.city.findFirst({ where: { name: city, state: { name: part("administrative_area_level_1") } }, select: { id: true } })
    : null;
  return {
    city,
    cityId: known?.id ?? null,
    area: part("sublocality_level_1", "sublocality_level_2", "neighborhood"),
    pincode: part("postal_code"),
    latitude: at.lat,
    longitude: at.lng,
  };
}

/** The "lat,lng" a form sends back when a suggestion was chosen. Null means: look the typed address up instead. */
export function chosenPoint(value: unknown): { latitude: number; longitude: number } | null {
  if (typeof value !== "string") return null;
  const [latitude, longitude] = value.split(",").map(Number);
  // Suggestions are India only, so a point outside it was not chosen from the list.
  return latitude > 6 && latitude < 38 && longitude > 68 && longitude < 98 ? { latitude, longitude } : null;
}
