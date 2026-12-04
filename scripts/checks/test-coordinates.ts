import assert from "node:assert/strict";
import {
  buildGoogleMapsDirectionsUrl,
  formatLocationWithWard,
  isWithinAvadiBounds,
  parseCoordinateInput,
  resolveCoordinateLocation,
  shouldAutoTriggerCoordinateSearch,
  stripWardSuffix,
} from "@/lib/coordinates";
import { detectAvadiWard, WardBoundaryPolygon } from "@/lib/wards";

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
  "5th Street, Sekkadu – Ward 37",
  "Nilamai Cheri – Ward 2",
  "5th Street, Sekkadu – Ward Unverified",
]) {
  assert.deepEqual(
    parseCoordinateInput(place),
    { kind: "none" },
    `Expected "${place}" to be treated as normal text search`,
  );
}

// 5b. Location display formatting & suffix stripping
assert.equal(
  formatLocationWithWard("5th Street, Sekkadu", 37, true),
  "5th Street, Sekkadu – Ward 37",
);
assert.equal(
  formatLocationWithWard("5th Street, Sekkadu – Ward 37", 37, true),
  "5th Street, Sekkadu – Ward 37",
);
assert.equal(
  formatLocationWithWard("Unnamed Lane, Avadi", null, false),
  "Unnamed Lane, Avadi – Ward Unverified",
);
assert.equal(
  stripWardSuffix("5th Street, Sekkadu – Ward 37"),
  "5th Street, Sekkadu",
);
assert.equal(
  stripWardSuffix("Unnamed Lane, Avadi – Ward Unverified"),
  "Unnamed Lane, Avadi",
);

// 6. Ward detection accuracy, polygon boundary handling, and unverified fallback
const samplePolygons: WardBoundaryPolygon[] = [
  {
    wardNo: 37,
    name: "Sekkadu",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [80.09, 13.11],
          [80.1, 13.11],
          [80.1, 13.12],
          [80.09, 13.12],
          [80.09, 13.11],
        ],
      ],
    },
  },
  {
    wardNo: 42,
    name: "JB Estate",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [80.1, 13.11],
          [80.11, 13.11],
          [80.11, 13.12],
          [80.1, 13.12],
          [80.1, 13.11],
        ],
      ],
    },
  },
];

const polyInside = detectAvadiWard("", "", "", 13.115, 80.095, {
  boundaryPolygons: samplePolygons,
});
assert.equal(polyInside.wardNo, 37);
assert.equal(polyInside.wardVerified, true);
assert.equal(polyInside.confidence, "polygon");

// Shared polygon edge disambiguated by locality
const polyEdgeDisambiguated = detectAvadiWard(
  "Main Road",
  "JB Estate",
  "Main Road, JB Estate",
  13.115,
  80.1,
  { boundaryPolygons: samplePolygons },
);
assert.equal(polyEdgeDisambiguated.wardNo, 42);
assert.equal(polyEdgeDisambiguated.wardVerified, true);
assert.equal(polyEdgeDisambiguated.confidence, "boundary-edge");

// Shared polygon edge without disambiguating locality stays unverified (never invents a ward)
const polyEdgeAmbiguous = detectAvadiWard(
  "Unnamed Street",
  "",
  "Avadi, Thiruvallur",
  13.115,
  80.1,
  { boundaryPolygons: samplePolygons },
);
assert.equal(polyEdgeAmbiguous.wardNo, null);
assert.equal(polyEdgeAmbiguous.wardVerified, false);
assert.equal(polyEdgeAmbiguous.confidence, "unverified");

// Without polygons: accurate street/locality detection vs noisy substring resistance
const jbEstateMatch = detectAvadiWard(
  "Poonamallee - Avadi Road",
  "JB Estate",
  "Poonamallee - Avadi Road, JB Estate, Avadi",
);
assert.equal(jbEstateMatch.wardNo, 42);
assert.equal(jbEstateMatch.wardVerified, true);

const sekkaduMatch = detectAvadiWard(
  "5th Street",
  "Sekkadu",
  "5th Street, Sekkadu, Avadi",
);
assert.equal(sekkaduMatch.wardNo, 37);
assert.equal(sekkaduMatch.wardVerified, true);

const kovilMatch = detectAvadiWard(
  "",
  "Kovilpadagai",
  "Kovilpathagaai, Kovilpadagai, Avadi",
);
assert.equal(kovilMatch.wardNo, 12);
assert.equal(kovilMatch.wardVerified, true);

const incompleteMatch = detectAvadiWard(
  "Unnamed Road",
  "",
  "Avadi, Thiruvallur, Tamil Nadu, 600054",
);
assert.equal(incompleteMatch.wardNo, null);
assert.equal(incompleteMatch.wardVerified, false);
assert.equal(incompleteMatch.confidence, "unverified");

// 7. Reverse geocoding resolution across multiple Avadi locations & abort handling
const sampleCoords: Array<[number, number]> = [
  [13.118802959725244, 80.10138992261818],
  [13.1095, 80.1195],
  [13.1425, 80.1012],
];
const resolvedSamples = await Promise.all(
  sampleCoords.map(([lat, lng]) => resolveCoordinateLocation(lat, lng)),
);
for (const sample of resolvedSamples) {
  assert.ok(sample.locationName.length > 0);
  assert.ok(sample.wardVerified);
  assert.ok(sample.wardNo !== null && sample.wardNo >= 1 && sample.wardNo <= 48);
  assert.equal(
    sample.displayLocation,
    `${sample.locationName} – Ward ${sample.wardNo}`,
  );
  assert.equal(sample.streetRecord?.streetName, sample.locationName);
  assert.equal(sample.streetRecord?.wardNo, sample.wardNo);
}
assert.notEqual(
  resolvedSamples[0].wardNo,
  resolvedSamples[1].wardNo === resolvedSamples[2].wardNo
    ? -1
    : resolvedSamples[2].wardNo,
  "Different Avadi wards should resolve dynamically rather than returning a fixed ward",
);

const abortController = new AbortController();
abortController.abort();
await assert.rejects(
  () => resolveCoordinateLocation(13.1147, 80.101, abortController.signal),
  (err: unknown) => err instanceof DOMException && err.name === "AbortError",
);

// 7. Google Maps Directions URL builder (shows visible name + area cleanly)
const foodDirUrl = buildGoogleMapsDirectionsUrl({
  name: "Domino's Pizza | Avadi, Chennai",
  area: "Natrajan Street, Sekkadu – Ward 15",
  latitude: 13.11980624587327,
  longitude: 80.09341720555176,
});
assert.equal(
  foodDirUrl,
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    "Domino's Pizza | Avadi, Chennai, Natrajan Street, Sekkadu",
  )}`,
);

const placeDirUrl = buildGoogleMapsDirectionsUrl({
  name: "Paruthipattu Lake",
  area: "Paruthipattu",
  latitude: 13.1169,
  longitude: 80.0972,
});
assert.equal(
  placeDirUrl,
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    "Paruthipattu Lake, Avadi, Chennai",
  )}`,
);

const avadiPlaceDirUrl = buildGoogleMapsDirectionsUrl({
  name: "Avadi Lake Park",
  area: "Paruthipattu",
  latitude: 13.1169,
  longitude: 80.0972,
});
assert.equal(
  avadiPlaceDirUrl,
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    "Avadi Lake Park, Paruthipattu",
  )}`,
);

const fallbackCoordUrl = buildGoogleMapsDirectionsUrl({
  latitude: 13.1169,
  longitude: 80.0972,
});
assert.equal(
  fallbackCoordUrl,
  "https://www.google.com/maps/dir/?api=1&destination=13.1169,80.0972",
);

// 10. Auto-trigger guard for pasted / complete Avadi coordinates
assert.equal(
  shouldAutoTriggerCoordinateSearch("13.110624941897768, 80.09480832426429"),
  true,
);
assert.equal(shouldAutoTriggerCoordinateSearch("13.1169, 80.0972"), true);
assert.equal(shouldAutoTriggerCoordinateSearch("13.1106, 8"), false);
assert.equal(shouldAutoTriggerCoordinateSearch("Kamaraj Nagar"), false);
assert.equal(shouldAutoTriggerCoordinateSearch("12.9000, 80.2000"), false);

console.log(
  `All coordinate & ward detection checks passed (${resolvedSamples.map((s) => `"${s.displayLocation}"`).join(" | ")}).`,
);
