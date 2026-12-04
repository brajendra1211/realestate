import { haversineDistanceKm } from "@/lib/geo";
import { prisma } from "@/lib/prisma";

// §3.15: "Nearby-amenity auto-tagging: given a flat's lat/long, auto-pull the nearest Mall, School, College,
// Hospital, Metro/Railway, Bus stand, Grocery market ... — the agent never types this manually."
//
// This is not AI: it is map data. OpenStreetMap's Overpass API (free, no key — the same "no paid Google Maps key"
// posture as the Nominatim geocoding in src/lib/geocode.ts) is asked for everything of each kind within 5 km of the
// property, and the nearest of each kind is kept. It runs by itself whenever a listing is saved.
// Public Overpass servers go down or get busy often, so every one of them is asked at the same time and the first
// good answer wins (one slow or broken server never holds a listing up).
const OVERPASS_URLS = [
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

export type AmenityCategory =
  | "Mall"
  | "School"
  | "College"
  | "Hospital"
  | "Metro/Railway"
  | "Bus Stand"
  | "Grocery Market"
  | "Petrol Pump"
  | "Highway";

type Tags = Record<string, string | undefined>;

type CategoryDef = {
  category: AmenityCategory;
  /** How far to look. Kinds that are everywhere in a city (schools, grocery, petrol pumps) use a short radius, which also keeps the query fast. */
  radiusM: number;
  /** Overpass selectors. `nwr` = node, way or relation: malls, schools and hospitals are usually mapped as building outlines, not points. */
  selectors: string[];
  match: (tags: Tags) => boolean;
  emoji: string;
};

const CATEGORIES: CategoryDef[] = [
  { category: "Mall", radiusM: 6000, emoji: "🛍️", selectors: [`nwr["shop"="mall"]`], match: (t) => t.shop === "mall" },
  { category: "School", radiusM: 3000, emoji: "🏫", selectors: [`nwr["amenity"="school"]`], match: (t) => t.amenity === "school" },
  { category: "College", radiusM: 6000, emoji: "🎓", selectors: [`nwr["amenity"~"^(college|university)$"]`], match: (t) => t.amenity === "college" || t.amenity === "university" },
  { category: "Hospital", radiusM: 5000, emoji: "🏥", selectors: [`nwr["amenity"="hospital"]`], match: (t) => t.amenity === "hospital" },
  {
    category: "Metro/Railway",
    radiusM: 6000,
    emoji: "🚇",
    selectors: [`nwr["railway"~"^(station|halt)$"]`, `nwr["station"="subway"]`],
    match: (t) => t.railway === "station" || t.railway === "halt" || t.station === "subway",
  },
  { category: "Bus Stand", radiusM: 6000, emoji: "🚌", selectors: [`nwr["amenity"="bus_station"]`], match: (t) => t.amenity === "bus_station" },
  { category: "Grocery Market", radiusM: 3000, emoji: "🛒", selectors: [`nwr["shop"~"^(supermarket|grocery|greengrocer)$"]`], match: (t) => /^(supermarket|grocery|greengrocer)$/.test(t.shop ?? "") },
  { category: "Petrol Pump", radiusM: 4000, emoji: "⛽", selectors: [`nwr["amenity"="fuel"]`], match: (t) => t.amenity === "fuel" },
  // "trunk" is OSM's tag for a National Highway in India, "primary" covers major state highways.
  { category: "Highway", radiusM: 5000, emoji: "🛣️", selectors: [`way["highway"~"^(trunk|primary)$"]`], match: (t) => t.highway === "trunk" || t.highway === "primary" },
];

export type NearbyAmenity = {
  category: AmenityCategory;
  name: string;
  distanceKm: number;
};

type OverpassElement = {
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Tags;
};

async function queryOneServer(url: string, query: string): Promise<OverpassElement[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 28000);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        // Overpass returns a bare 406 without these — same identification requirement as Nominatim.
        Accept: "application/json, */*",
        "User-Agent": "BayaEstate/1.0 (nearby-amenity lookup)",
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Overpass ${response.status}`);
    // A server that is broken answers 200 with an HTML error page: this then throws and the other servers win.
    const data = (await response.json()) as { elements?: OverpassElement[] };
    if (!Array.isArray(data.elements)) throw new Error("Overpass: no elements");
    return data.elements;
  } finally {
    clearTimeout(timeout);
  }
}

async function queryOverpass(query: string): Promise<OverpassElement[] | null> {
  try {
    return await Promise.any(OVERPASS_URLS.map((url) => queryOneServer(url, query)));
  } catch {
    return null;
  }
}

// Best-effort: returns [] on any failure (both servers down, no results) rather than blocking listing creation —
// this is an enrichment, not a required field.
export async function getNearbyAmenities(latitude: number, longitude: number): Promise<NearbyAmenity[]> {
  // `out center tags` so building outlines and roads come back with one point of their own.
  const query = `[out:json][timeout:25];(${CATEGORIES.flatMap((c) => c.selectors.map((selector) => `${selector}(around:${c.radiusM},${latitude},${longitude});`)).join("")});out center tags;`;

  const elements = await queryOverpass(query);
  if (!elements) return [];

  const found: NearbyAmenity[] = [];
  for (const def of CATEGORIES) {
    let best: NearbyAmenity | null = null;
    for (const el of elements) {
      if (!el.tags || !def.match(el.tags)) continue;
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      if (elLat == null || elLon == null) continue;
      const distanceKm = Math.round(haversineDistanceKm({ latitude, longitude }, { latitude: elLat, longitude: elLon }) * 10) / 10;
      if (distanceKm * 1000 > def.radiusM) continue;
      if (!best || distanceKm < best.distanceKm) {
        const name = (def.category === "Highway" ? el.tags.ref : undefined) || el.tags.name || el.tags["name:en"] || "";
        best = { category: def.category, name, distanceKm };
      }
    }
    if (best) found.push(best);
  }
  return found; // in the order of CATEGORIES: Mall, School, College, Hospital, ...
}

export function formatAmenitiesNote(amenities: NearbyAmenity[]): string | null {
  if (amenities.length === 0) return null;
  return amenities.map((a) => (a.name ? `${a.category}: ${a.name} (${a.distanceKm}km)` : `${a.category} (${a.distanceKm}km)`)).join(" | ");
}

export function amenityEmoji(category: string): string {
  return CATEGORIES.find((c) => c.category === category)?.emoji ?? "📍";
}

/** Reads the stored note ("Mall: X (2.3km) | School (0.4km)") back into rows for the website and the app. */
export function parseNearbyNote(note: string | null | undefined): { category: string; name: string; distanceKm: number; emoji: string }[] {
  if (!note) return [];
  const rows: { category: string; name: string; distanceKm: number; emoji: string }[] = [];
  for (const part of note.split(" | ")) {
    const m = part.match(/^(.+?)(?:: (.+))? \(([\d.]+)km\)$/);
    if (!m) continue;
    rows.push({ category: m[1], name: m[2] ?? "", distanceKm: Number(m[3]), emoji: amenityEmoji(m[1]) });
  }
  return rows;
}

// ---- Background filling -------------------------------------------------------------------------------------
// The lookup can take 10+ seconds on a busy public server, so a listing is saved straight away and its nearby
// places are filled in a moment later by itself. A listing that has none yet (older ones, or a failed lookup) gets
// them the next time somebody opens it; failed lookups are retried at most once an hour.
const inFlight = new Set<string>();
const lastTried = new Map<string, number>();
const RETRY_AFTER_MS = 60 * 60 * 1000;

async function fill(key: string, latitude: number, longitude: number, save: (note: string) => Promise<unknown>) {
  const last = lastTried.get(key);
  if (inFlight.has(key) || (last && Date.now() - last < RETRY_AFTER_MS)) return;
  inFlight.add(key);
  lastTried.set(key, Date.now());
  try {
    const note = formatAmenitiesNote(await getNearbyAmenities(latitude, longitude));
    if (note) await save(note);
  } catch {
    // an enrichment: never breaks anything
  } finally {
    inFlight.delete(key);
  }
}

export function fillNearbyForAgentListing(id: string, latitude: number, longitude: number) {
  return fill(`agentListing:${id}`, latitude, longitude, (note) => prisma.agentListing.update({ where: { id }, data: { nearbyAmenities: note } }));
}

export function fillNearbyForProperty(id: string, latitude: number, longitude: number) {
  return fill(`property:${id}`, latitude, longitude, (note) => prisma.property.update({ where: { id }, data: { nearbyAmenities: note } }));
}
