// Run: npx tsx scripts/check-places.ts
// Address suggestions: what is asked of Google, how its answers are read, and that no key or a refusal means "none".
import "dotenv/config";
import assert from "node:assert/strict";
import { chosenPoint, findPlace, suggestPlaces } from "../src/lib/places";

let asked: { url: string; body: Record<string, unknown> }[] = [];
let answer: { status: number; body: unknown } = { status: 200, body: {} };
globalThis.fetch = (async (url: string, init?: RequestInit) => {
  asked.push({ url, body: init?.body ? JSON.parse(String(init.body)) : {} });
  return new Response(JSON.stringify(answer.body), { status: answer.status });
}) as typeof fetch;
console.error = () => {}; // refusals below are logged on purpose

async function main() {
  delete process.env.GOOGLE_MAPS_API_KEY;
  assert.deepEqual(await suggestPlaces("sector 62"), []);
  assert.equal(await findPlace("ChIJtest-place_1"), null);
  assert.equal(asked.length, 0, "without a key Google is never asked");

  process.env.GOOGLE_MAPS_API_KEY = "test-key";
  answer.body = {
    suggestions: [
      { placePrediction: { placeId: "ChIJtest-place_1", structuredFormat: { mainText: { text: "Sector 62" }, secondaryText: { text: "Noida, Uttar Pradesh, India" } } } },
      { placePrediction: { placeId: "ChIJtest-place_2", structuredFormat: { mainText: { text: "India Gate" } } } },
      { queryPrediction: {} },
    ],
  };
  assert.deepEqual(await suggestPlaces("se"), [], "two letters are not searched");
  assert.equal(asked.length, 0);
  assert.deepEqual(await suggestPlaces(" sector 62 ", "Noida"), [
    { id: "ChIJtest-place_1", main: "Sector 62", secondary: "Noida, Uttar Pradesh" },
    { id: "ChIJtest-place_2", main: "India Gate", secondary: "" },
  ]);
  assert.deepEqual(asked[0].body, { input: "sector 62, Noida", inputOffset: 9, includedRegionCodes: ["in"], languageCode: "en" });
  await suggestPlaces("sector 62 noida", "Noida");
  assert.equal(asked[1].body.input, "sector 62 noida", "the city is not added twice");

  const parts = (...p: [string, string][]) => p.map(([long_name, type]) => ({ long_name, types: [type, "political"] }));
  answer.body = {
    status: "OK",
    results: [
      {
        geometry: { location: { lat: 28.62, lng: 77.36 } },
        address_components: parts(["Sector 62", "sublocality_level_1"], ["Zz Test City", "locality"], ["Uttar Pradesh", "administrative_area_level_1"], ["201309", "postal_code"]),
      },
    ],
  };
  assert.deepEqual(await findPlace("ChIJtest-place_1"), { city: "Zz Test City", cityId: null, area: "Sector 62", pincode: "201309", latitude: 28.62, longitude: 77.36 });
  // A village: no locality, so the district (level 3), not the division (level 2).
  answer.body = {
    results: [{ geometry: { location: { lat: 28.4, lng: 77.5 } }, address_components: parts(["Zz Division", "administrative_area_level_2"], ["Zz District", "administrative_area_level_3"]) }],
  };
  assert.equal((await findPlace("ChIJtest-place_1"))?.city, "Zz District");

  asked = [];
  assert.equal(await findPlace("x&key=other"), null, "only a real place id reaches Google");
  assert.equal(asked.length, 0);

  answer = { status: 403, body: { error: { message: "API key not valid" } } };
  assert.deepEqual(await suggestPlaces("sector 62"), []);
  answer = { status: 200, body: { status: "REQUEST_DENIED", error_message: "This API is not activated", results: [] } };
  assert.equal(await findPlace("ChIJtest-place_1"), null);

  assert.deepEqual(chosenPoint("28.62,77.36"), { latitude: 28.62, longitude: 77.36 });
  for (const bad of ["", "0,0", "51.5,-0.12", "28.62", "a,b", null, undefined, 28.62]) assert.equal(chosenPoint(bad), null, String(bad));
  console.log("ok");
  process.exit(0);
}
main();
