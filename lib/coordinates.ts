import {
  detectWardFromPolygons,
  reverseGeocodeAvadi,
  StreetItem,
  WARD_BOUNDARY_POLYGONS,
  WardBoundaryPolygon,
  WardDetectionConfidence,
} from "@/lib/wards";

export type CoordinateParseResult =
  | { kind: "none" }
  | { kind: "valid"; lat: number; lng: number }
  | { kind: "invalid"; reason: string };

export interface ResolvedCoordinateLocation {
  locationName: string;
  displayLocation: string;
  wardNo: number | null;
  wardVerified: boolean;
  confidence: WardDetectionConfidence;
  matchedReason?: string;
  streetRecord: StreetItem | null;
  usedFallback: boolean;
}

const TRAILING_WARD_SUFFIX_RE = /\s*[–-]\s*Ward\s+(?:\d{1,2}|Unverified)\s*$/i;

export function stripWardSuffix(value: string): string {
  return value.replace(TRAILING_WARD_SUFFIX_RE, "").trim();
}

export function formatLocationWithWard(
  locationName: string,
  wardNo: number | null | undefined,
  wardVerified: boolean = Boolean(wardNo && wardNo >= 1 && wardNo <= 48),
): string {
  const cleanName = stripWardSuffix(locationName) || "Selected Avadi Location";
  if (wardVerified && wardNo && wardNo >= 1 && wardNo <= 48) {
    return `${cleanName} – Ward ${wardNo}`;
  }
  return `${cleanName} – Ward Unverified`;
}

export const AVADI_BOUNDS = {
  minLat: 13.01,
  maxLat: 13.22,
  minLng: 79.99,
  maxLng: 80.2,
} as const;

const STRICT_DECIMAL_RE = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
const COORD_LIKE_TOKEN_RE = /^[+-]?[\d.]+$/;
const HAS_DECIMAL_RE = /^[+-]?\d+\.\d+$/;

export function isWithinAvadiBounds(lat: number, lng: number): boolean {
  return (
    lat >= AVADI_BOUNDS.minLat &&
    lat <= AVADI_BOUNDS.maxLat &&
    lng >= AVADI_BOUNDS.minLng &&
    lng <= AVADI_BOUNDS.maxLng
  );
}

function validateLatLngRange(lat: number, lng: number): CoordinateParseResult {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return {
      kind: "invalid",
      reason: "Malformed coordinates. Expected valid decimal numbers.",
    };
  }

  const latValid = lat >= -90 && lat <= 90;
  const lngValid = lng >= -180 && lng <= 180;

  if (!latValid && !lngValid) {
    return {
      kind: "invalid",
      reason:
        "Latitude must be between -90 and 90, and longitude must be between -180 and 180.",
    };
  }

  if (!latValid) {
    return {
      kind: "invalid",
      reason: "Latitude must be between -90 and 90.",
    };
  }

  if (!lngValid) {
    return {
      kind: "invalid",
      reason: "Longitude must be between -180 and 180.",
    };
  }

  return { kind: "valid", lat, lng };
}

/**
 * Parses user input from a location search field to detect valid
 * latitude/longitude coordinate pairs, malformed coordinate attempts,
 * or normal place-name queries (`kind: "none"`).
 */
export function parseCoordinateInput(input: string): CoordinateParseResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { kind: "none" };
  }

  if (trimmed.includes(",")) {
    const parts = trimmed.split(",").map((part) => part.trim());

    if (parts.some((part) => part.length === 0)) {
      const hasCoordToken = parts.some(
        (part) => part.length > 0 && COORD_LIKE_TOKEN_RE.test(part),
      );
      if (hasCoordToken) {
        return {
          kind: "invalid",
          reason:
            "Incomplete coordinate pair. Expected format: latitude, longitude.",
        };
      }
      return { kind: "none" };
    }

    if (parts.length === 2) {
      const [latPart, lngPart] = parts;
      if (
        STRICT_DECIMAL_RE.test(latPart) &&
        STRICT_DECIMAL_RE.test(lngPart)
      ) {
        return validateLatLngRange(Number(latPart), Number(lngPart));
      }

      if (
        COORD_LIKE_TOKEN_RE.test(latPart) &&
        COORD_LIKE_TOKEN_RE.test(lngPart)
      ) {
        return {
          kind: "invalid",
          reason:
            "Malformed coordinates. Expected valid decimal numbers for latitude and longitude.",
        };
      }

      if (
        (HAS_DECIMAL_RE.test(latPart) && !/\s/.test(lngPart)) ||
        (HAS_DECIMAL_RE.test(lngPart) && !/\s/.test(latPart))
      ) {
        return {
          kind: "invalid",
          reason:
            "Malformed coordinates. Expected valid decimal numbers for latitude and longitude.",
        };
      }

      return { kind: "none" };
    }

    if (parts.every((part) => COORD_LIKE_TOKEN_RE.test(part))) {
      return {
        kind: "invalid",
        reason:
          "Malformed coordinates. Expected two numbers: latitude, longitude.",
      };
    }

    return { kind: "none" };
  }

  const tokens = trimmed.split(/\s+/);

  if (tokens.length === 1) {
    const token = tokens[0];
    if (COORD_LIKE_TOKEN_RE.test(token) && token.includes(".")) {
      return {
        kind: "invalid",
        reason:
          "Please enter both latitude and longitude (e.g. 13.1147, 80.1010).",
      };
    }
    return { kind: "none" };
  }

  if (tokens.length === 2) {
    const [latToken, lngToken] = tokens;
    if (
      STRICT_DECIMAL_RE.test(latToken) &&
      STRICT_DECIMAL_RE.test(lngToken)
    ) {
      return validateLatLngRange(Number(latToken), Number(lngToken));
    }

    if (
      COORD_LIKE_TOKEN_RE.test(latToken) &&
      COORD_LIKE_TOKEN_RE.test(lngToken)
    ) {
      return {
        kind: "invalid",
        reason:
          "Malformed coordinates. Expected valid decimal numbers for latitude and longitude.",
      };
    }

    if (HAS_DECIMAL_RE.test(latToken) || HAS_DECIMAL_RE.test(lngToken)) {
      return {
        kind: "invalid",
        reason:
          "Malformed coordinates. Expected valid decimal numbers for latitude and longitude.",
      };
    }

    return { kind: "none" };
  }

  if (tokens.every((token) => COORD_LIKE_TOKEN_RE.test(token))) {
    return {
      kind: "invalid",
      reason:
        "Malformed coordinates. Expected two numbers: latitude, longitude.",
    };
  }

  return { kind: "none" };
}

/**
 * Reverse-geocodes coordinates using `reverseGeocodeAvadi` and authoritative boundary checks,
 * returning clean location text, dynamic ward detection (or unverified state when not confident),
 * and formatted display text (`"<Location> – Ward <N>"` or `"<Location> – Ward Unverified"`).
 */
export async function resolveCoordinateLocation(
  lat: number,
  lng: number,
  signal?: AbortSignal,
  boundaryPolygons: WardBoundaryPolygon[] = WARD_BOUNDARY_POLYGONS,
): Promise<ResolvedCoordinateLocation> {
  const buildStreetItem = (name: string, wardNo: number): StreetItem => ({
    id: `coord-w${wardNo}-${lat.toFixed(5)}-${lng.toFixed(5)}`,
    streetName: name,
    wardNo,
    wardCode: `WD-${String(wardNo).padStart(2, "0")}`,
  });

  try {
    const detected = await reverseGeocodeAvadi(
      lat,
      lng,
      signal,
      boundaryPolygons,
    );
    const wardNo =
      detected.wardVerified &&
      detected.wardNo !== null &&
      detected.wardNo >= 1 &&
      detected.wardNo <= 48
        ? detected.wardNo
        : null;
    const wardVerified = wardNo !== null;
    const rawCandidate =
      stripWardSuffix(detected.streetName.trim()) ||
      stripWardSuffix(detected.address.trim());
    const locationName =
      rawCandidate || `Avadi (${lat.toFixed(5)}, ${lng.toFixed(5)})`;

    return {
      locationName,
      displayLocation: formatLocationWithWard(locationName, wardNo, wardVerified),
      wardNo,
      wardVerified,
      confidence: detected.confidence,
      matchedReason: detected.matchedReason,
      streetRecord: wardNo !== null ? buildStreetItem(locationName, wardNo) : null,
      usedFallback: !rawCandidate,
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }

    // Even if Nominatim fails/offline, check authoritative polygons directly before returning unverified
    const { insideWards, edgeWards } = detectWardFromPolygons(
      lat,
      lng,
      boundaryPolygons,
    );
    const polygonCandidates = Array.from(new Set([...insideWards, ...edgeWards]));
    const polygonWard =
      polygonCandidates.length === 1 ? polygonCandidates[0] : null;
    const fallbackName = `Avadi (${lat.toFixed(5)}, ${lng.toFixed(5)})`;

    return {
      locationName: fallbackName,
      displayLocation: formatLocationWithWard(
        fallbackName,
        polygonWard,
        polygonWard !== null,
      ),
      wardNo: polygonWard,
      wardVerified: polygonWard !== null,
      confidence: polygonWard !== null ? "polygon" : "unverified",
      matchedReason:
        polygonWard !== null
          ? `Boundary polygon match (Ward ${polygonWard})`
          : "Ward could not be verified (reverse-geocoding unavailable)",
      streetRecord:
        polygonWard !== null ? buildStreetItem(fallbackName, polygonWard) : null,
      usedFallback: true,
    };
  }
}

export function shouldAutoTriggerCoordinateSearch(input: string): boolean {
  const parsed = parseCoordinateInput(input);
  return parsed.kind === "valid" && isWithinAvadiBounds(parsed.lat, parsed.lng);
}

/**
 * Builds a free Google Maps Directions (`api=1`) URL using the place/shop name and area
 * so Google Maps displays the place and area name rather than raw GPS coordinates.
 */
export function buildGoogleMapsDirectionsUrl(options: {
  name?: string | null;
  area?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}): string | null {
  const cleanName = stripWardSuffix((options.name || "").trim());
  const cleanArea = stripWardSuffix((options.area || "").trim());
  if (cleanName || cleanArea) {
    const combinedLower = `${cleanName} ${cleanArea}`.toLowerCase();
    const hasAvadi = combinedLower.includes("avadi");
    const parts = [
      cleanName,
      cleanArea && !cleanName.toLowerCase().includes(cleanArea.toLowerCase())
        ? cleanArea
        : "",
      !hasAvadi ? "Avadi, Chennai" : "",
    ].filter(Boolean);

    if (parts.length > 0) {
      return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(parts.join(", "))}`;
    }
  }

  if (
    typeof options.latitude === "number" &&
    Number.isFinite(options.latitude) &&
    typeof options.longitude === "number" &&
    Number.isFinite(options.longitude)
  ) {
    return `https://www.google.com/maps/dir/?api=1&destination=${options.latitude},${options.longitude}`;
  }

  return null;
}
