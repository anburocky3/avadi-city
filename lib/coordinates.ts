import { getWardName } from "@/data/wards";
import { reverseGeocodeAvadi, StreetItem } from "@/lib/wards";

export type CoordinateParseResult =
  | { kind: "none" }
  | { kind: "valid"; lat: number; lng: number }
  | { kind: "invalid"; reason: string };

export interface ResolvedCoordinateLocation {
  locationName: string;
  wardNo: number;
  streetRecord: StreetItem;
  usedFallback: boolean;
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
 * Reverse-geocodes coordinates using the existing `reverseGeocodeAvadi` utility
 * and builds a consistent location name, ward number, and `StreetItem` fallback.
 */
export async function resolveCoordinateLocation(
  lat: number,
  lng: number,
  signal?: AbortSignal,
): Promise<ResolvedCoordinateLocation> {
  const buildStreetItem = (name: string, wardNo: number): StreetItem => ({
    id: `coord-w${wardNo}-${lat.toFixed(5)}-${lng.toFixed(5)}`,
    streetName: name,
    wardNo,
    wardCode: `WD-${String(wardNo).padStart(2, "0")}`,
  });

  try {
    const detected = await reverseGeocodeAvadi(lat, lng, signal);
    const wardNo =
      detected.wardNo >= 1 && detected.wardNo <= 48 ? detected.wardNo : 14;
    const candidateName = detected.streetName.trim() || detected.address.trim();

    if (candidateName) {
      return {
        locationName: candidateName,
        wardNo,
        streetRecord: buildStreetItem(candidateName, wardNo),
        usedFallback: false,
      };
    }

    const fallbackName = `${getWardName(wardNo)}, Avadi (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
    return {
      locationName: fallbackName,
      wardNo,
      streetRecord: buildStreetItem(fallbackName, wardNo),
      usedFallback: true,
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }

    const defaultWard = 14;
    const fallbackName = `Avadi (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
    return {
      locationName: fallbackName,
      wardNo: defaultWard,
      streetRecord: buildStreetItem(fallbackName, defaultWard),
      usedFallback: true,
    };
  }
}
