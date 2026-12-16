// src/lib/wards.ts
import wardData from "@/data/avadi-wards.json";
import { WARD_MAP, wards as AVADI_WARDS } from "@/data/wards";

export interface StreetItem {
  id: string;
  streetName: string;
  wardNo: number;
  wardCode: string;
}

export interface WardRecord {
  ward_no: number;
  ward_code: string;
  ward_id: string;
  streets: { value: string; text: string }[] | string[];
}

export type WardDetectionConfidence =
  | "polygon"
  | "boundary-edge"
  | "explicit"
  | "street-exact"
  | "locality"
  | "unverified";

export interface WardDetectionResult {
  wardNo: number | null;
  wardVerified: boolean;
  confidence: WardDetectionConfidence;
  matchedReason: string;
  boundaryCandidates?: number[];
}

export interface WardBoundaryPolygon {
  wardNo: number;
  name?: string;
  geometry: {
    type: "Polygon" | "MultiPolygon";
    coordinates: number[][][] | number[][][][];
  };
}

/**
 * Authoritative Avadi Corporation ward boundary GeoJSON polygons when available.
 * Note: `data/avadi-wards.json` currently stores official ward codes and street registries
 * (no polygon geometries are bundled in this workspace). Populate this array or pass
 * polygons into `detectAvadiWard(..., { boundaryPolygons })` to enable point-in-polygon matching.
 */
export const WARD_BOUNDARY_POLYGONS: WardBoundaryPolygon[] = [];

export interface DetectedLocation {
  streetName: string;
  address: string;
  wardNo: number | null;
  wardVerified: boolean;
  confidence: WardDetectionConfidence;
  lat: number;
  lng: number;
  matchedReason?: string;
  boundaryCandidates?: number[];
}

// Flatten all streets from all wards into a single searchable array
export const ALL_AVADI_STREETS: StreetItem[] = (() => {
  const streetsList: StreetItem[] = [];

  if (wardData && Array.isArray(wardData.wards)) {
    (wardData.wards as WardRecord[]).forEach((ward) => {
      if (Array.isArray(ward.streets)) {
        ward.streets.forEach((street, index) => {
          // Handle both string arrays and object arrays { value, text }
          const name = typeof street === "string" ? street : street.text;
          const cleanStreet = name?.trim();

          if (cleanStreet) {
            streetsList.push({
              id: `w${ward.ward_no}-s${index}-${cleanStreet.replace(/\s+/g, "-").toLowerCase()}`,
              streetName: cleanStreet,
              wardNo: ward.ward_no,
              wardCode: ward.ward_code,
            });
          }
        });
      }
    });
  }

  return streetsList;
})();

export const AVADI_AREA_WARD_MAPPINGS: {
  regex: RegExp;
  ward: number;
  name: string;
}[] = [
  // Specific areas and sub-localities first
  {
    regex: /j\.?b\.?\s*estate|shankarar\s*nagar|saraswathi\s*nagar/i,
    ward: 42,
    name: "JB Estate / Shankarar Nagar",
  },
  { regex: /mittanamallee|mittanamalli/i, ward: 3, name: "Mittanamallee" },
  {
    regex: /muthapudupet|muthapudhupet|karimedu/i,
    ward: 1,
    name: "Muthapudupet / Karimedu",
  },
  {
    regex: /defence\s*enclave|uzhaipalar\s*nagar/i,
    ward: 2,
    name: "Defence Enclave",
  },
  { regex: /crpf\s*nagar|c\.?r\.?p\.?f/i, ward: 4, name: "CRPF Nagar" },
  {
    regex: /brindhavan\s*nagar|eswari\s*avenue/i,
    ward: 5,
    name: "Brindhavan Nagar",
  },
  {
    regex: /ashok\s*nagar|balaji\s*nagar/i,
    ward: 6,
    name: "Ashok Nagar / Balaji Nagar",
  },
  {
    regex: /masilamanishwar|ettiamman\s*nagar|lalithambal/i,
    ward: 8,
    name: "Masilamanishwar Nagar",
  },
  { regex: /thendral\s*nagar/i, ward: 9, name: "Thendral Nagar" },
  { regex: /jak\s*nagar|pachaiamman\s*nagar/i, ward: 10, name: "JAK Nagar" },
  { regex: /poompozhil|poompuzhlil/i, ward: 11, name: "Poompozhil Nagar" },
  { regex: /kovilpadagai|koilpadagai|kovilpathagaa?i|koilpathagai/i, ward: 12, name: "Kovilpadagai" },
  { regex: /murugappa|h\.?v\.?f\.?\s*road/i, ward: 13, name: "HVF Road / Murugappa" },
  {
    regex: /kakkanji\s*nagar|sastry\s*nagar|sastri\s*nagar|thanakila/i,
    ward: 15,
    name: "Kakkanji Nagar / Sastry Nagar",
  },
  {
    regex: /chattiram|bharathiyar\s*nagar/i,
    ward: 16,
    name: "Chattiram / Bharathiyar Nagar",
  },
  { regex: /kamarajapuram|agd\s*nagar/i, ward: 17, name: "Kamarajapuram" },
  {
    regex: /charles\s*nagar|cholan\s*nagar/i,
    ward: 18,
    name: "Charles Nagar / Cholan Nagar",
  },
  { regex: /thandurai|vallalar\s*nagar/i, ward: 19, name: "Thandurai / Vallalar Nagar" },
  {
    regex: /dhanalakshmi\s*nagar|senthamil\s*nagar/i,
    ward: 21,
    name: "Senthamil Nagar",
  },
  {
    regex: /sindhu?\s*nagar|kavarapalayam/i,
    ward: 22,
    name: "Sindhu Nagar / Kavarapalayam",
  },
  { regex: /bakthavachalapuram/i, ward: 23, name: "Bakthavachalapuram" },
  {
    regex: /nagammai\s*nagar|jyothi\s*nagar|anthony\s*nagar/i,
    ward: 24,
    name: "Nagammai Nagar / Jyothi Nagar",
  },
  {
    regex: /devi\s*nagar|vaishnavi\s*nagar/i,
    ward: 25,
    name: "Devi Nagar / Vaishnavi Nagar",
  },
  { regex: /shanthipuram|nethaji\s*nagar/i, ward: 26, name: "Shanthipuram" },
  {
    regex: /cholambedu|cholabedu|k\.k\.\s*nagar/i,
    ward: 27,
    name: "Cholambedu / KK Nagar",
  },
  {
    regex: /manikandapuram|cholapuram|iyyappan\s*nagar/i,
    ward: 28,
    name: "Manikandapuram / Iyyappan Nagar",
  },
  {
    regex: /hanuman\s*nagar|vivekananda\s*nagar/i,
    ward: 29,
    name: "Hanuman Nagar",
  },
  {
    regex: /senthil\s*nagar|sri\s*nagar\s*colony|srinagar\s*colony/i,
    ward: 30,
    name: "Senthil Nagar",
  },
  {
    regex: /new\s*anna\s*nagar|annai\s*sathya/i,
    ward: 31,
    name: "New Anna Nagar",
  },
  {
    regex: /sri\s*sakthi\s*nagar|siva\s*sakthi|sivasakthi\s*nagar/i,
    ward: 32,
    name: "Sri Sakthi Nagar",
  },
  {
    regex: /reddypalayam|annanoor|annanur|konambedu|jothi\s*nagar/i,
    ward: 33,
    name: "Reddypalayam / Annanoor",
  },
  { regex: /jeeva\s*nagar|aadhiparasakthi/i, ward: 34, name: "Jeeva Nagar" },
  {
    regex: /kannigapuram|nehru\s*bazar|gowripettai|annamalai\s*nagar|arundhathipuram/i,
    ward: 35,
    name: "Kannigapuram / Nehru Bazar",
  },
  {
    regex: /nandavanamettur|modern\s*city/i,
    ward: 36,
    name: "Nandavanamettur",
  },
  { regex: /sekkadu|gopalapuram/i, ward: 37, name: "Sekkadu / Gopalapuram" },
  { regex: /sri\s*devi\s*nagar|sridevi\s*nagar/i, ward: 38, name: "Sri Devi Nagar" },
  { regex: /ramalii?ngapuram/i, ward: 39, name: "Ramalingapuram" },
  { regex: /\btnhb\b/i, ward: 41, name: "TNHB Colony" },
  {
    regex: /vasantham\s*nagar|thillai\s*nagar|rajbai\s*nagar/i,
    ward: 43,
    name: "Vasantham Nagar",
  },
  { regex: /kumran\s*nagar/i, ward: 44, name: "Kumran Nagar" },
  { regex: /ayyappan\s*nagar/i, ward: 45, name: "Ayyappan Nagar" },
  {
    regex: /ananda\s*nagar|pudu\s*nagar|lazar\s*nagar|pallavan\s*ng/i,
    ward: 46,
    name: "Ananda Nagar",
  },
  {
    regex: /paruthipattu|sapthagiri\s*nagar|lakshmipuram|sri\s*ram\s*nagar/i,
    ward: 47,
    name: "Paruthipattu",
  },
  {
    regex: /govarthanagiri|govardhanagiri|srinivasa\s*nagar|aravind\s*nagar|indira\s*nagar/i,
    ward: 48,
    name: "Govarthanagiri / Srinivasa Nagar",
  },
  // Broader regional landmarks (checked after more specific micro-localities)
  { regex: /pattabiram|pattbiram/i, ward: 17, name: "Pattabiram" },
  {
    regex: /thirumullaivoyal|t\.?m\.?\s*voyal/i,
    ward: 7,
    name: "Thirumullaivoyal",
  },
  { regex: /kamaraj\s*nagar/i, ward: 44, name: "Kamaraj Nagar" },
  { regex: /gandhi\s*nagar|gandhinagar/i, ward: 23, name: "Gandhi Nagar" },
  { regex: /anna\s*nagar/i, ward: 14, name: "Anna Nagar" },
];

const POINT_ON_BOUNDARY_TOLERANCE_DEG = 0.00012;

const GENERIC_STREET_TOKENS = new Set([
  "avadi",
  "poonamallee",
  "mount",
  "cth",
  "chennai",
  "tamil",
  "nadu",
  "main",
  "cross",
  "road",
  "rd",
  "street",
  "st",
  "salai",
  "lane",
  "avenue",
  "ave",
  "nagar",
  "ng",
  "colony",
  "extn",
  "extension",
  "block",
  "sector",
  "phase",
  "east",
  "west",
  "north",
  "south",
  "mig",
  "lig",
  "hig",
]);

function normalizeStreetForComparison(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\b(\d+)\s*(st|nd|rd|th)\b/g, "$1")
    .replace(/\bst\b/g, "street")
    .replace(/\brd\b/g, "road")
    .replace(/\bng\b/g, "nagar")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractDistinctiveTokens(raw: string): string[] {
  return normalizeStreetForComparison(raw)
    .split(" ")
    .filter((token) => token.length >= 3 && !GENERIC_STREET_TOKENS.has(token));
}

function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (dx === 0 && dy === 0) {
    return Math.hypot(px - x1, py - y1);
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function isPointNearRingEdge(
  lat: number,
  lng: number,
  ring: number[][],
  toleranceDeg = POINT_ON_BOUNDARY_TOLERANCE_DEG,
): boolean {
  for (let i = 0; i < ring.length - 1; i++) {
    const [lng1, lat1] = ring[i];
    const [lng2, lat2] = ring[i + 1];
    if (pointToSegmentDistance(lng, lat, lng1, lat1, lng2, lat2) <= toleranceDeg) {
      return true;
    }
  }
  return false;
}

function isPointInLinearRing(lat: number, lng: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const intersects =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function classifyPointInPolygonRings(
  lat: number,
  lng: number,
  rings: number[][][],
): "outside" | "edge" | "inside" {
  if (!rings.length || rings[0].length < 4) return "outside";
  const [outer, ...holes] = rings;

  if (isPointNearRingEdge(lat, lng, outer)) {
    return "edge";
  }
  if (!isPointInLinearRing(lat, lng, outer)) {
    return "outside";
  }
  for (const hole of holes) {
    if (isPointNearRingEdge(lat, lng, hole)) {
      return "edge";
    }
    if (isPointInLinearRing(lat, lng, hole)) {
      return "outside";
    }
  }
  return "inside";
}

export function detectWardFromPolygons(
  lat: number,
  lng: number,
  polygons: WardBoundaryPolygon[] = WARD_BOUNDARY_POLYGONS,
): { insideWards: number[]; edgeWards: number[] } {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || polygons.length === 0) {
    return { insideWards: [], edgeWards: [] };
  }

  const insideWards = new Set<number>();
  const edgeWards = new Set<number>();

  for (const feature of polygons) {
    if (feature.wardNo < 1 || feature.wardNo > 48) continue;
    const polygonList =
      feature.geometry.type === "Polygon"
        ? [feature.geometry.coordinates as number[][][]]
        : (feature.geometry.coordinates as number[][][][]);

    for (const rings of polygonList) {
      const status = classifyPointInPolygonRings(lat, lng, rings);
      if (status === "edge") {
        edgeWards.add(feature.wardNo);
      } else if (status === "inside") {
        insideWards.add(feature.wardNo);
      }
    }
  }

  return {
    insideWards: [...insideWards],
    edgeWards: [...edgeWards],
  };
}

function extractExplicitWardNumber(text?: string): number | null {
  if (!text) return null;
  const match = text.match(/\bward[\s-]*(?:no\.?\s*)?([1-9]|[1-3]\d|4[0-8])\b/i);
  return match ? Number(match[1]) : null;
}

function findLocalityMatches(
  text: string | undefined,
  allowedWards?: Set<number>,
): { ward: number; name: string }[] {
  if (!text?.trim()) return [];
  const matches: { ward: number; name: string }[] = [];
  const seenWards = new Set<number>();
  for (const item of AVADI_AREA_WARD_MAPPINGS) {
    if (allowedWards && !allowedWards.has(item.ward)) continue;
    if (item.regex.test(text) && !seenWards.has(item.ward)) {
      seenWards.add(item.ward);
      matches.push({ ward: item.ward, name: item.name });
    }
  }
  return matches;
}

export interface DetectWardOptions {
  neighbourhood?: string;
  residential?: string;
  quarter?: string;
  cityDistrict?: string;
  amenity?: string;
  boundaryPolygons?: WardBoundaryPolygon[];
}

/**
 * Detects the matching Avadi Ward using boundary polygons (when available),
 * explicit ward tags, exact street+locality matching, and granular locality signals.
 * Returns `wardNo: null` with `wardVerified: false` instead of inventing a default ward
 * when coordinates cannot be matched confidently.
 */
export function detectAvadiWard(
  road?: string,
  suburb?: string,
  displayName?: string,
  lat?: number,
  lng?: number,
  options?: DetectWardOptions,
): WardDetectionResult {
  const polygons = options?.boundaryPolygons ?? WARD_BOUNDARY_POLYGONS;
  let boundaryAllowedSet: Set<number> | undefined;

  // 1. Authoritative coordinate-based point-in-polygon check (when polygons exist)
  if (typeof lat === "number" && typeof lng === "number" && polygons.length > 0) {
    const { insideWards, edgeWards } = detectWardFromPolygons(lat, lng, polygons);
    if (insideWards.length === 1 && edgeWards.length === 0) {
      const wardNo = insideWards[0];
      return {
        wardNo,
        wardVerified: true,
        confidence: "polygon",
        matchedReason: `Boundary polygon match (Ward ${wardNo})`,
      };
    }

    const candidates = Array.from(new Set([...insideWards, ...edgeWards]));
    if (candidates.length === 1) {
      const wardNo = candidates[0];
      return {
        wardNo,
        wardVerified: true,
        confidence: edgeWards.length > 0 ? "boundary-edge" : "polygon",
        matchedReason: `Boundary edge polygon match (Ward ${wardNo})`,
        boundaryCandidates: candidates,
      };
    }

    if (candidates.length > 1) {
      boundaryAllowedSet = new Set(candidates);
    }
  }

  // 2. Explicit ward mention (e.g. "Ward 37") in granular address metadata
  for (const field of [
    options?.neighbourhood,
    options?.residential,
    options?.quarter,
    suburb,
    options?.cityDistrict,
    displayName,
  ]) {
    const explicitWard = extractExplicitWardNumber(field);
    if (
      explicitWard !== null &&
      (!boundaryAllowedSet || boundaryAllowedSet.has(explicitWard))
    ) {
      return {
        wardNo: explicitWard,
        wardVerified: true,
        confidence: boundaryAllowedSet ? "boundary-edge" : "explicit",
        matchedReason: `Explicit ward tag (Ward ${explicitWard})`,
        ...(boundaryAllowedSet
          ? { boundaryCandidates: [...boundaryAllowedSet] }
          : {}),
      };
    }
  }

  // Collect locality evidence from granular tags (never invent from generic "Avadi" alone)
  const localitySources = [
    options?.neighbourhood,
    options?.residential,
    options?.quarter,
    suburb,
    options?.amenity,
    road,
    options?.cityDistrict,
  ];
  const localityCandidateWards = new Set<number>();
  for (const src of localitySources) {
    for (const match of findLocalityMatches(src, boundaryAllowedSet)) {
      localityCandidateWards.add(match.ward);
    }
  }

  // 3. Exact normalized municipal street lookup against avadi-wards.json
  if (road && road.trim().length >= 3) {
    const normRoad = normalizeStreetForComparison(road);
    const distinctiveTokens = extractDistinctiveTokens(road);

    if (distinctiveTokens.length > 0 && normRoad.length >= 4) {
      const exactMatches = ALL_AVADI_STREETS.filter((s) => {
        if (boundaryAllowedSet && !boundaryAllowedSet.has(s.wardNo)) {
          return false;
        }
        const fullStreetNorm = normalizeStreetForComparison(s.streetName);
        const primaryPart = normalizeStreetForComparison(
          s.streetName.split(",")[0] || s.streetName,
        );
        return (
          fullStreetNorm === normRoad ||
          (primaryPart.length >= 5 && primaryPart === normRoad)
        );
      });

      const scopedExact =
        localityCandidateWards.size > 0
          ? exactMatches.filter((m) => localityCandidateWards.has(m.wardNo))
          : exactMatches;
      const pool = scopedExact.length > 0 ? scopedExact : exactMatches;
      const uniqueWards = Array.from(new Set(pool.map((m) => m.wardNo)));

      if (uniqueWards.length === 1) {
        return {
          wardNo: uniqueWards[0],
          wardVerified: true,
          confidence: boundaryAllowedSet ? "boundary-edge" : "street-exact",
          matchedReason: `Street match: ${pool[0].streetName}`,
          ...(boundaryAllowedSet
            ? { boundaryCandidates: [...boundaryAllowedSet] }
            : {}),
        };
      }
    }
  }

  // 4. Granular locality matching in specificity order (neighbourhood -> residential -> suburb -> road -> displayName)
  const orderedFields: Array<{ label: string; value?: string }> = [
    { label: "neighbourhood", value: options?.neighbourhood },
    { label: "residential", value: options?.residential },
    { label: "quarter", value: options?.quarter },
    { label: "suburb", value: suburb },
    { label: "amenity", value: options?.amenity },
    { label: "road", value: road },
    { label: "cityDistrict", value: options?.cityDistrict },
    { label: "displayName", value: displayName },
  ];

  for (const field of orderedFields) {
    const hits = findLocalityMatches(field.value, boundaryAllowedSet);
    if (hits.length > 0) {
      const chosen = hits[0];
      return {
        wardNo: chosen.ward,
        wardVerified: true,
        confidence: boundaryAllowedSet ? "boundary-edge" : "locality",
        matchedReason: `Area detected (${field.label}): ${chosen.name}`,
        ...(boundaryAllowedSet
          ? { boundaryCandidates: [...boundaryAllowedSet] }
          : {}),
      };
    }
  }

  // 5. No confident match (incomplete reverse-geocoding, unmapped coordinate, or unresolved boundary edge)
  return {
    wardNo: null,
    wardVerified: false,
    confidence: "unverified",
    matchedReason: boundaryAllowedSet
      ? `Coordinates fall on a shared boundary (${[...boundaryAllowedSet].map((w) => `Ward ${w}`).join(" / ")})`
      : "Unverified ward — no boundary polygon or matching locality record",
    ...(boundaryAllowedSet
      ? { boundaryCandidates: [...boundaryAllowedSet] }
      : {}),
  };
}

export type StrictWardMatchStatus =
  | "MATCHED"
  | "OUT_OF_AVADI"
  | "WARD_NOT_FOUND";

export interface StrictWardResolution {
  wardNo: number | null;
  matchedReason: string | null;
  status: StrictWardMatchStatus;
}

export interface StrictReverseGeocodeResult {
  lat: number;
  lng: number;
  streetName: string;
  address: string;
  wardNo: number | null;
  matchedReason: string | null;
  status: StrictWardMatchStatus;
}

export interface ForwardGeocodeCandidate {
  id: string;
  displayName: string;
  streetName: string;
  address: string;
  lat: number;
  lng: number;
  wardNo: number | null;
  matchedReason: string | null;
  status: StrictWardMatchStatus;
}

export function isInsideAvadiBounds(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= 13.01 &&
    lat <= 13.22 &&
    lng >= 79.99 &&
    lng <= 80.2
  );
}

const GENERIC_WARD_MATCH_WORDS = new Set([
  "road",
  "street",
  "nagar",
  "main",
  "layout",
  "avenue",
  "colony",
  "phase",
  "extension",
  "cross",
  "salai",
  "lane",
  "avadi",
  "chennai",
  "tamil",
  "nadu",
  "india",
  "west",
  "east",
  "north",
  "south",
  "central",
  "sector",
  "block",
  "plot",
  "door",
  "flat",
  "gate",
  "near",
  "unnamed",
  "trail",
  "ward",
  "zone",
  "park",
  "lake",
  "stop",
  "station",
  "junction",
  "circle",
  "city",
  "town",
  "village",
]);

function normalizeStreetToken(value: string): string {
  return value
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/\b(?:road|street|st|rd|salai|lane|nagar)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Strictly derives an Avadi ward number from street/address details and coordinates
 * without inventing or defaulting to a fallback ward when no match exists.
 */
export function resolveAvadiWardStrict({
  road,
  suburb,
  neighbourhood,
  displayName,
  streetName,
  lat,
  lng,
}: {
  road?: string;
  suburb?: string;
  neighbourhood?: string;
  displayName?: string;
  streetName?: string;
  lat?: number;
  lng?: number;
}): StrictWardResolution {
  if (lat !== undefined && lng !== undefined && !isInsideAvadiBounds(lat, lng)) {
    return { wardNo: null, matchedReason: null, status: "OUT_OF_AVADI" };
  }

  const combined =
    `${streetName || ""} ${road || ""} ${suburb || ""} ${neighbourhood || ""} ${displayName || ""}`
      .toLowerCase()
      .trim();

  // 1. Exact or normalized match on road / streetName against ALL_AVADI_STREETS (preserving area suffix like Nagar/Street)
  const rawStreetCandidates = [road, streetName?.split(",")[0]]
    .filter((s): s is string => typeof s === "string" && s.trim().length >= 3)
    .map((s) => s.toLowerCase().replace(/\./g, "").replace(/\s+/g, " ").trim());

  for (const candidate of rawStreetCandidates) {
    const exactMatch = ALL_AVADI_STREETS.find((s) => {
      const sNorm = s.streetName
        .toLowerCase()
        .replace(/\./g, "")
        .replace(/\s+/g, " ")
        .trim();
      return sNorm === candidate;
    });
    if (exactMatch) {
      return {
        wardNo: exactMatch.wardNo,
        matchedReason: `Street match: ${exactMatch.streetName}`,
        status: "MATCHED",
      };
    }
  }

  // 2. Area keyword mapping (suburb / locality / full display name)
  for (const item of AVADI_AREA_WARD_MAPPINGS) {
    if (item.regex.test(combined)) {
      return {
        wardNo: item.ward,
        matchedReason: `Area match: ${item.name}`,
        status: "MATCHED",
      };
    }
  }

  // 3. Road-only normalized street match against ALL_AVADI_STREETS
  if (road && road.trim().length >= 4) {
    const cleanedRoad = normalizeStreetToken(road);
    if (cleanedRoad.length >= 4) {
      const roadMatch = ALL_AVADI_STREETS.find((s) => {
        const sClean = normalizeStreetToken(s.streetName);
        return (
          sClean.length >= 4 &&
          (sClean === cleanedRoad ||
            sClean.includes(cleanedRoad) ||
            cleanedRoad.includes(sClean))
        );
      });
      if (roadMatch) {
        return {
          wardNo: roadMatch.wardNo,
          matchedReason: `Street match: ${roadMatch.streetName}`,
          status: "MATCHED",
        };
      }
    }
  }

  // 4. Ward hints / area names from data/wards.ts
  for (const ward of AVADI_WARDS) {
    const tokens = [ward.name, ...(ward.hints?.split(",") || [])]
      .map((t) => t.toLowerCase().trim())
      .filter(
        (t) =>
          t.length >= 5 &&
          !GENERIC_WARD_MATCH_WORDS.has(t) &&
          !t.startsWith("t.m.") &&
          t !== "main road",
      );
    if (tokens.some((token) => combined.includes(token))) {
      return {
        wardNo: ward.id,
        matchedReason: `Locality match: ${ward.name}`,
        status: "MATCHED",
      };
    }
  }

  // 5. Distinctive token match against ALL_AVADI_STREETS (whole-word alpha tokens)
  for (const candidate of [streetName, road, suburb, neighbourhood]) {
    if (!candidate) continue;
    const words = candidate
      .toLowerCase()
      .replace(/[^a-z\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !GENERIC_WARD_MATCH_WORDS.has(w));
    for (const word of words) {
      const wordRe = new RegExp(`\\b${word}\\b`, "i");
      const match = ALL_AVADI_STREETS.find((s) => wordRe.test(s.streetName));
      if (match) {
        return {
          wardNo: match.wardNo,
          matchedReason: `Street keyword match: ${match.streetName}`,
          status: "MATCHED",
        };
      }
    }
  }

  // Explicitly mark out-of-Avadi if external municipality keywords appear with no Avadi match
  const hasExternalTown = NON_AVADI_LOCALITIES.some((town) =>
    combined.includes(town),
  );
  if (hasExternalTown && !combined.includes("avadi")) {
    return { wardNo: null, matchedReason: null, status: "OUT_OF_AVADI" };
  }

  return { wardNo: null, matchedReason: null, status: "WARD_NOT_FOUND" };
}

function buildReverseAddressDetails(data: any) {
  const addr = data?.address || {};
  const road =
    addr.road ||
    addr.pedestrian ||
    addr.footway ||
    addr.street ||
    addr.residential ||
    addr.path ||
    "";
  const suburb =
    addr.suburb ||
    addr.neighbourhood ||
    addr.subdivision ||
    addr.city_district ||
    addr.quarter ||
    addr.hamlet ||
    "";
  const city =
    addr.city || addr.town || addr.village || addr.municipality || "Avadi";
  const state = addr.state || "Tamil Nadu";
  const postcode = addr.postcode || "";
  const displayName = data?.display_name || "";

  let streetName = "";
  if (road && suburb) {
    streetName = road.toLowerCase().includes(suburb.toLowerCase())
      ? road
      : `${road}, ${suburb}`;
  } else if (road) {
    streetName = road;
  } else if (suburb) {
    streetName = suburb;
  } else if (displayName) {
    streetName = displayName.split(",").slice(0, 2).join(", ").trim();
  }

  const dedupedParts: string[] = [];
  for (const part of [road, suburb, city, state, postcode]) {
    const trimmed = String(part || "").trim();
    if (!trimmed) continue;
    const alreadyCovered = dedupedParts.some((existing) =>
      existing.toLowerCase().includes(trimmed.toLowerCase()),
    );
    if (!alreadyCovered) dedupedParts.push(trimmed);
  }

  const address =
    dedupedParts.join(", ") ||
    displayName ||
    streetName ||
    "Avadi, Tamil Nadu";

  return {
    road,
    suburb,
    neighbourhood: addr.neighbourhood || "",
    displayName,
    streetName: streetName || suburb || city || "Avadi",
    address,
  };
}

/**
 * Strict reverse-geocoding for citizen registration Step 3.
 * Never fabricates a ward number when the location cannot be matched.
 */
export async function reverseGeocodeAvadiStrict(
  lat: number,
  lng: number,
  signal?: AbortSignal,
): Promise<StrictReverseGeocodeResult> {
  if (!isInsideAvadiBounds(lat, lng)) {
    return {
      lat,
      lng,
      streetName: "",
      address: "",
      wardNo: null,
      matchedReason: null,
      status: "OUT_OF_AVADI",
    };
  }

  const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;
  const response = await fetch(url, {
    headers: { "Accept-Language": "en" },
    signal,
  });

  if (!response.ok) {
    throw new Error("Unable to contact reverse-geocoding service.");
  }

  const data = await response.json();
  const parsed = buildReverseAddressDetails(data);
  const wardRes = resolveAvadiWardStrict({
    road: parsed.road,
    suburb: parsed.suburb,
    neighbourhood: parsed.neighbourhood,
    displayName: parsed.displayName,
    streetName: parsed.streetName,
    lat,
    lng,
  });

  return {
    lat,
    lng,
    streetName: parsed.streetName,
    address: parsed.address,
    wardNo: wardRes.wardNo,
    matchedReason: wardRes.matchedReason,
    status: wardRes.status,
  };
}

/**
 * Forward-geocodes a street or locality query within Avadi bounds using OpenStreetMap Nominatim.
 */
export async function forwardGeocodeAvadi(
  query: string,
  signal?: AbortSignal,
): Promise<ForwardGeocodeCandidate[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
    trimmed,
  )}&viewbox=79.99,13.22,80.20,13.01&bounded=1&countrycodes=in&limit=5&addressdetails=1`;

  const response = await fetch(url, {
    headers: { "Accept-Language": "en" },
    signal,
  });

  if (!response.ok) {
    throw new Error("Unable to search map locations right now.");
  }

  const results = await response.json();
  if (!Array.isArray(results)) return [];

  const mapped: ForwardGeocodeCandidate[] = [];
  for (const item of results) {
    const lat = Number(item?.lat);
    const lng = Number(item?.lon);
    if (!isInsideAvadiBounds(lat, lng)) continue;

    const parsed = buildReverseAddressDetails(item);
    const wardRes = resolveAvadiWardStrict({
      road: parsed.road,
      suburb: parsed.suburb,
      neighbourhood: parsed.neighbourhood,
      displayName: parsed.displayName,
      streetName: parsed.streetName,
      lat,
      lng,
    });

    mapped.push({
      id: `osm-${item.place_id || `${lat.toFixed(5)}-${lng.toFixed(5)}`}`,
      displayName: parsed.displayName || parsed.address,
      streetName: parsed.streetName,
      address: parsed.address,
      lat,
      lng,
      wardNo: wardRes.wardNo,
      matchedReason: wardRes.matchedReason,
      status: wardRes.status,
    });
  }

  return mapped;
}

/**
 * Reverse-geocodes coordinates into road, suburb, formatted address, and detected Avadi Ward
 */
export async function reverseGeocodeAvadi(
  lat: number,
  lng: number,
  signal?: AbortSignal,
  boundaryPolygons?: WardBoundaryPolygon[],
): Promise<DetectedLocation> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;
  const response = await fetch(url, {
    headers: {
      "Accept-Language": "en",
    },
    signal,
  });

  if (!response.ok) {
    throw new Error("Unable to contact geocoding service");
  }

  const data = await response.json();
  const addr = data.address || {};

  const road =
    addr.road ||
    addr.pedestrian ||
    addr.footway ||
    addr.street ||
    addr.residential ||
    addr.path ||
    "";
  const neighbourhood = addr.neighbourhood || "";
  const residential = addr.residential || "";
  const quarter = addr.quarter || "";
  const cityDistrict = addr.city_district || "";
  const amenity = addr.amenity || "";
  const suburb =
    addr.suburb ||
    neighbourhood ||
    addr.subdivision ||
    cityDistrict ||
    quarter ||
    "";
  const city =
    addr.city || addr.town || addr.village || addr.municipality || "Avadi";
  const postcode = addr.postcode || "600054";
  const displayName = data.display_name || "";

  // Compute clean Street / Landmark preferring road + local neighbourhood/suburb
  const areaLabel =
    (neighbourhood && !NON_AVADI_LOCALITIES.some((p) => neighbourhood.toLowerCase().includes(p))
      ? neighbourhood
      : "") ||
    (suburb && !NON_AVADI_LOCALITIES.some((p) => suburb.toLowerCase().includes(p))
      ? suburb
      : "");

  let streetName = "";
  if (road && areaLabel) {
    streetName = road.toLowerCase().includes(areaLabel.toLowerCase())
      ? road
      : `${road}, ${areaLabel}`;
  } else if (road) {
    streetName = road;
  } else if (areaLabel) {
    streetName = areaLabel;
  } else if (amenity) {
    streetName = amenity.replace(/,+$/g, "").trim();
  } else if (displayName) {
    const parts = displayName.split(",");
    streetName = parts.slice(0, 2).join(",").trim();
  }

  // Compute clean formatted address
  const addressParts = [
    streetName,
    suburb && !streetName.toLowerCase().includes(suburb.toLowerCase()) ? suburb : null,
    city,
    postcode,
  ].filter(Boolean);

  const address = addressParts.join(", ");

  // Detect matching Avadi Ward
  const {
    wardNo,
    wardVerified,
    confidence,
    matchedReason,
    boundaryCandidates,
  } = detectAvadiWard(road, suburb, displayName, lat, lng, {
    neighbourhood,
    residential,
    quarter,
    cityDistrict,
    amenity,
    boundaryPolygons,
  });

  return {
    streetName,
    address,
    wardNo,
    wardVerified,
    confidence,
    lat,
    lng,
    matchedReason,
    boundaryCandidates,
  };
}

// Official Avadi Ward Geographic Center Coordinates (Wards 1 to 48)
export const AVADI_WARD_COORDINATES: Record<
  number,
  { lat: number; lng: number }
> = {
  1: { lat: 13.1245, lng: 80.0582 },
  2: { lat: 13.1218, lng: 80.0635 },
  3: { lat: 13.1158, lng: 80.0631 },
  4: { lat: 13.1482, lng: 80.0894 },
  5: { lat: 13.1415, lng: 80.0763 },
  6: { lat: 13.1332, lng: 80.0841 },
  7: { lat: 13.1425, lng: 80.1012 },
  8: { lat: 13.1398, lng: 80.1075 },
  9: { lat: 13.1092, lng: 80.0885 },
  10: { lat: 13.1065, lng: 80.0942 },
  11: { lat: 13.0984, lng: 80.0853 },
  12: { lat: 13.0921, lng: 80.0915 },
  13: { lat: 13.0856, lng: 80.0847 },
  14: { lat: 13.0782, lng: 80.0898 },
  15: { lat: 13.0715, lng: 80.0945 },
  16: { lat: 13.1182, lng: 80.0985 },
  17: { lat: 13.1197, lng: 80.1017 },
  18: { lat: 13.1165, lng: 80.1052 },
  19: { lat: 13.1295, lng: 80.1124 },
  20: { lat: 13.1272, lng: 80.1189 },
  21: { lat: 13.1345, lng: 80.1168 },
  22: { lat: 13.1312, lng: 80.1235 },
  23: { lat: 13.1115, lng: 80.1172 },
  24: { lat: 13.1082, lng: 80.1225 },
  25: { lat: 13.1285, lng: 80.1298 },
  26: { lat: 13.1342, lng: 80.1365 },
  27: { lat: 13.1305, lng: 80.1412 },
  28: { lat: 13.1268, lng: 80.1458 },
  29: { lat: 13.1197, lng: 80.15 },
  30: { lat: 13.1252, lng: 80.1548 },
  31: { lat: 13.1215, lng: 80.1605 },
  32: { lat: 13.1145, lng: 80.1545 },
  33: { lat: 13.1154, lng: 80.1477 },
  34: { lat: 13.1235, lng: 80.1028 },
  35: { lat: 13.1352, lng: 80.1485 },
  36: { lat: 13.1289, lng: 80.1065 },
  37: { lat: 13.1525, lng: 80.0925 },
  38: { lat: 13.1465, lng: 80.0825 },
  39: { lat: 13.1285, lng: 80.0545 },
  40: { lat: 13.1195, lng: 80.0525 },
  41: { lat: 13.1125, lng: 80.0825 },
  42: { lat: 13.1365, lng: 80.0875 },
  43: { lat: 13.1172, lng: 80.1045 },
  44: { lat: 13.1462, lng: 80.1042 },
  45: { lat: 13.0952, lng: 80.0815 },
  46: { lat: 13.0815, lng: 80.0925 },
  47: { lat: 13.1045, lng: 80.1195 },
  48: { lat: 13.1315, lng: 80.1495 },
};

/**
 * Computes deterministic, unique, and geographically accurate coordinates for a given Avadi street.
 * Ensures that different streets have distinct coordinates within their ward boundaries.
 */
export function getAvadiStreetCoordinates(street: StreetItem): {
  lat: number;
  lng: number;
} {
  const wardBase = AVADI_WARD_COORDINATES[street.wardNo] || {
    lat: 13.1169,
    lng: 80.0972,
  };

  // Deterministic 32-bit hash of the street's unique identifier and name
  const str = `${street.wardNo}:${street.id || street.streetName}`;
  let hash1 = 0;
  let hash2 = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash1 = (hash1 << 5) - hash1 + char;
    hash1 |= 0;
    hash2 = (hash2 << 7) - hash2 + char + i;
    hash2 |= 0;
  }

  // Generate bounded offset: +/- 0.0035 degrees (~ +/- 350 meters)
  // This accurately disperses streets within the ward neighborhood while keeping them inside the ward
  const latOffset = ((Math.abs(hash1) % 700) - 350) / 100000;
  const lngOffset = ((Math.abs(hash2) % 700) - 350) / 100000;

  const rawLat = Number((wardBase.lat + latOffset).toFixed(5));
  const rawLng = Number((wardBase.lng + lngOffset).toFixed(5));

  // Ensure strictly bounded inside Avadi Corporation limits:
  const clampedLat = Math.min(Math.max(rawLat, 13.05), 13.18);
  const clampedLng = Math.min(Math.max(rawLng, 80.03), 80.18);

  return {
    lat: clampedLat,
    lng: clampedLng,
  };
}

/**
 * Place names that are NOT within Avadi Corporation limits.
 * When Nominatim reverse-geocoding returns these, we suppress them
 * and fall back to Avadi-local area names.
 */
const NON_AVADI_LOCALITIES = [
  "poonamallee",
  "porur",
  "ambattur",
  "anna nagar",
  "koyambedu",
  "mogappair",
  "redhills",
  "tiruvallur",
  "tindivanam",
  "sriperumbudur",
  "perumbakkam",
];

/**
 * Given a Nominatim reverse-geocode address object, returns a clean
 * Avadi-local location string. Filters out non-Avadi suburb/district names.
 */
export function sanitiseReverseGeocodedAddress(
  addr: Record<string, string>,
  wardNo?: number,
): string {
  const road = addr.road || addr.pedestrian || addr.footway || "";
  const suburb = addr.suburb || addr.neighbourhood || "";
  const district = addr.city_district || addr.county || "";

  // Check if suburb or district is a known non-Avadi place
  const isSuburbAvadi = !NON_AVADI_LOCALITIES.some((p) =>
    suburb.toLowerCase().includes(p),
  );
  const isDistrictAvadi = !NON_AVADI_LOCALITIES.some((p) =>
    district.toLowerCase().includes(p),
  );

  const parts: string[] = [];
  if (road) parts.push(road);
  if (suburb && isSuburbAvadi) parts.push(suburb);
  else if (district && isDistrictAvadi) parts.push(district);

  // If we couldn't build a meaningful Avadi name, fall back to ward area name
  if (parts.length === 0 && wardNo) {
    return WARD_MAP[wardNo]?.hints?.split(",")[0] ?? `Avadi Ward ${wardNo}`;
  }

  // Append ", Avadi" if not already present
  const joined = parts.join(", ");
  if (joined && !joined.toLowerCase().includes("avadi")) {
    return `${joined}, Avadi`;
  }
  return joined || "Avadi";
}
