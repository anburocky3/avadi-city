import assert from "node:assert/strict";
import {
  isWithinAvadiBounds,
  parseCoordinateInput,
  resolveCoordinateLocation,
} from "@/lib/coordinates";

// 1. Valid coordinate formats
assert.deepEqual(
  parseCoordinateInput("13.118802959725244, 80.10138992261818"),
  {
    kind: "valid",
    lat: 13.118802959725244,
    lng: 80.10138992261818,
  },
);
assert.deepEqual(parseCoordinateInput("13.1147, 80.1010"), {
  kind: "valid",
  lat: 13.1147,
  lng: 80.101,
});
assert.deepEqual(parseCoordinateInput("13.1147,80.1010"), {
  kind: "valid",
  lat: 13.1147,
  lng: 80.101,
});
assert.deepEqual(parseCoordinateInput("13.1147 80.1010"), {
  kind: "valid",
  lat: 13.1147,
  lng: 80.101,
});
assert.deepEqual(parseCoordinateInput("-33.8688, 151.2093"), {
  kind: "valid",
  lat: -33.8688,
  lng: 151.2093,
});
assert.deepEqual(parseCoordinateInput("  +13.1147 ,  +80.1010  "), {
  kind: "valid",
  lat: 13.1147,
  lng: 80.101,
});
assert.deepEqual(parseCoordinateInput("-90, 180"), {
  kind: "valid",
  lat: -90,
  lng: 180,
});

// 2. Avadi bounds validation
assert.equal(isWithinAvadiBounds(13.118802959725244, 80.10138992261818), true);
assert.equal(isWithinAvadiBounds(13.1147, 80.101), true);
assert.equal(isWithinAvadiBounds(-33.8688, 151.2093), false);

// 3. Invalid latitude / longitude ranges (must NOT fall back to text search)
assert.equal(parseCoordinateInput("91, 80.1010").kind, "invalid");
assert.equal(parseCoordinateInput("-90.5, 80.1010").kind, "invalid");
assert.equal(parseCoordinateInput("13.1147, 181").kind, "invalid");
assert.equal(parseCoordinateInput("13.1147, -180.1").kind, "invalid");
assert.equal(parseCoordinateInput("95 200").kind, "invalid");

// 4. Malformed coordinates (must NOT fall back to text search)
assert.equal(parseCoordinateInput("13.1147,").kind, "invalid");
assert.equal(parseCoordinateInput(", 80.1010").kind, "invalid");
assert.equal(parseCoordinateInput("13.11.47, 80.1010").kind, "invalid");
assert.equal(parseCoordinateInput("13.1147, 80.10.10").kind, "invalid");
assert.equal(parseCoordinateInput("13.1147, 80.1010, 50").kind, "invalid");
assert.equal(parseCoordinateInput("13.1147 80.1010 50").kind, "invalid");
assert.equal(parseCoordinateInput("13.1147").kind, "invalid");
assert.equal(parseCoordinateInput("13.1147, abc").kind, "invalid");

// 5. Normal location-name queries (must pass through as "none")
for (const place of [
  "",
  "   ",
  "Avadi",
  "Avadi Railway Station",
  "Pattabiram",
  "Bharathi Nagar",
  "Avadi Amman Temple",
  "100 Feet Road",
  "Ward 14",
  "12, Gandhi Road",
  "600054",
]) {
  assert.deepEqual(
    parseCoordinateInput(place),
    { kind: "none" },
    `Expected "${place}" to be treated as normal text search`,
  );
}

// 6. Reverse geocoding resolution & abort handling
const resolved = await resolveCoordinateLocation(
  13.118802959725244,
  80.10138992261818,
);
assert.ok(resolved.locationName.length > 0);
assert.ok(resolved.wardNo >= 1 && resolved.wardNo <= 48);
assert.equal(resolved.streetRecord.streetName, resolved.locationName);
assert.equal(resolved.streetRecord.wardNo, resolved.wardNo);

const abortController = new AbortController();
abortController.abort();
await assert.rejects(
  () => resolveCoordinateLocation(13.1147, 80.101, abortController.signal),
  (err: unknown) => err instanceof DOMException && err.name === "AbortError",
);

console.log(
  `All coordinate parser & reverse-geocoding checks passed (resolved sample: "${resolved.locationName}", Ward ${resolved.wardNo}).`,
);
