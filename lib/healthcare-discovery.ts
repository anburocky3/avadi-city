/**
 * Healthcare Discovery helpers for Avadi Connect Hospitals & Pharmacies:
 * 1. Dynamic Open / Closed / 24-Hours status calculation with overnight hours support
 * 2. 12-hour AM/PM time formatting
 * 3. Geolocation & Haversine distance calculations
 * 4. Directions URL generation using exact facility coordinates
 * 5. Official Avadi Municipal Ward coordinates mapping
 */

export interface FacilityTimingsLike {
  is24x7?: boolean;
  openingTime?: string | null;
  closingTime?: string | null;
  timings?: string | null;
}

export interface FacilityOpenStatus {
  isOpen: boolean;
  is24x7: boolean;
  label: "OPEN 24 HOURS" | "OPEN NOW" | "CLOSED";
  displayTimings: string;
}

// Official Avadi Ward Geographic Center Coordinates (Wards 1 to 48)
export const WARD_COORDINATES: Record<number, { lat: number; lng: number }> = {
  1: { lat: 13.1185, lng: 80.1012 },
  2: { lat: 13.1215, lng: 80.1045 },
  3: { lat: 13.1245, lng: 80.1082 },
  4: { lat: 13.1278, lng: 80.1115 },
  5: { lat: 13.1312, lng: 80.1148 },
  6: { lat: 13.1345, lng: 80.1182 },
  7: { lat: 13.1382, lng: 80.1215 },
  8: { lat: 13.1415, lng: 80.1248 },
  9: { lat: 13.1145, lng: 80.1065 },
  10: { lat: 13.1178, lng: 80.1098 },
  11: { lat: 13.1212, lng: 80.1132 },
  12: { lat: 13.1245, lng: 80.1165 },
  13: { lat: 13.1278, lng: 80.1198 },
  14: { lat: 13.1169, lng: 80.0972 }, // Avadi Municipal HQ / City Centre
  15: { lat: 13.1195, lng: 80.0995 },
  16: { lat: 13.1228, lng: 80.1028 },
  17: { lat: 13.1262, lng: 80.1062 },
  18: { lat: 13.1295, lng: 80.1095 },
  19: { lat: 13.1095, lng: 80.0995 },
  20: { lat: 13.1128, lng: 80.1028 },
  21: { lat: 13.1162, lng: 80.1062 },
  22: { lat: 13.1195, lng: 80.1095 },
  23: { lat: 13.1228, lng: 80.1128 },
  24: { lat: 13.1045, lng: 80.0945 },
  25: { lat: 13.1078, lng: 80.0978 },
  26: { lat: 13.1112, lng: 80.1012 },
  27: { lat: 13.1145, lng: 80.1045 },
  28: { lat: 13.1178, lng: 80.1078 },
  29: { lat: 13.0995, lng: 80.0895 },
  30: { lat: 13.1028, lng: 80.0928 },
  31: { lat: 13.1062, lng: 80.0962 },
  32: { lat: 13.1095, lng: 80.0995 },
  33: { lat: 13.0945, lng: 80.0845 },
  34: { lat: 13.0978, lng: 80.0878 },
  35: { lat: 13.1012, lng: 80.0912 },
  36: { lat: 13.0895, lng: 80.0795 },
  37: { lat: 13.0928, lng: 80.0828 },
  38: { lat: 13.1155, lng: 80.1005 },
  39: { lat: 13.1188, lng: 80.1038 },
  40: { lat: 13.1222, lng: 80.1072 },
  41: { lat: 13.1255, lng: 80.1105 },
  42: { lat: 13.1365, lng: 80.0875 },
  43: { lat: 13.1172, lng: 80.1045 },
  44: { lat: 13.1462, lng: 80.1042 },
  45: { lat: 13.0952, lng: 80.0815 },
  46: { lat: 13.0815, lng: 80.0925 },
  47: { lat: 13.1045, lng: 80.1195 },
  48: { lat: 13.1315, lng: 80.1495 },
};

import { parseTimeToMinutes } from "@/lib/food-discovery";

export { parseTimeToMinutes };

/**
 * Formats a time string into standard 12-hour AM/PM format (e.g. "9:00 AM", "10:00 PM").
 * Strictly avoids 24-hour/railway notation like "09:00" or "22:00".
 */
export function formatTimeTo12Hour(timeStr: string | null | undefined): string {
  if (!timeStr) return "";
  const minutes = parseTimeToMinutes(timeStr);
  if (minutes === null) return timeStr.trim();

  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const period = h >= 12 ? "PM" : "AM";
  const displayHours = h % 12 === 0 ? 12 : h % 12;
  const displayMinutes = m < 10 ? `0${m}` : `${m}`;

  return `${displayHours}:${displayMinutes} ${period}`;
}

/**
 * Dynamically calculates whether a healthcare facility is currently open or closed,
 * taking into account:
 * - is24x7 flag or 24-hour indicators -> always "OPEN 24 HOURS"
 * - Normal daytime hours (e.g. 9:00 AM to 9:00 PM)
 * - Overnight hours spanning midnight (e.g. 10:00 PM to 6:00 AM)
 * - AM/PM formatting for user display
 */
export function checkFacilityOpenStatus(
  facility: FacilityTimingsLike,
  currentDate = new Date()
): FacilityOpenStatus {
  const timingCombined = `${facility.openingTime || ""} ${facility.closingTime || ""} ${facility.timings || ""}`.toLowerCase();

  // 1. Check for 24-hour availability
  const is24Hour =
    Boolean(facility.is24x7) ||
    timingCombined.includes("24 hour") ||
    timingCombined.includes("24x7") ||
    timingCombined.includes("24/7") ||
    timingCombined.includes("all day");

  if (is24Hour) {
    return {
      isOpen: true,
      is24x7: true,
      label: "OPEN 24 HOURS",
      displayTimings: "Open 24 Hours",
    };
  }

  // 2. Resolve opening and closing minutes
  let startMin: number | null = null;
  let endMin: number | null = null;

  if (facility.openingTime) startMin = parseTimeToMinutes(facility.openingTime);
  if (facility.closingTime) endMin = parseTimeToMinutes(facility.closingTime);

  // Fallback: extract start & end from timings string (e.g. "9:00 AM – 9:00 PM" or "7:00 AM - 11:00 PM")
  if ((startMin === null || endMin === null) && facility.timings) {
    const parts = facility.timings.split(/–|-|to/i);
    if (parts.length >= 2) {
      if (startMin === null) startMin = parseTimeToMinutes(parts[0]);
      if (endMin === null) endMin = parseTimeToMinutes(parts[1]);
    }
  }

  // If no hours could be resolved, default to daytime 9:00 AM to 9:00 PM
  if (startMin === null) startMin = 9 * 60; // 9:00 AM
  if (endMin === null) endMin = 21 * 60; // 9:00 PM

  // Compute 12-hour display string
  const startStr = formatTimeTo12Hour(`${Math.floor(startMin / 60)}:${startMin % 60}`);
  const endStr = formatTimeTo12Hour(`${Math.floor(endMin / 60)}:${endMin % 60}`);
  const displayTimings = `${startStr} – ${endStr}`;

  // Current minutes from midnight
  const currentMinutes = currentDate.getHours() * 60 + currentDate.getMinutes();

  let isOpen = false;
  if (startMin <= endMin) {
    // Normal daytime operation (e.g. 9:00 AM [540] to 9:00 PM [1260])
    isOpen = currentMinutes >= startMin && currentMinutes <= endMin;
  } else {
    // Overnight operation (e.g. 10:00 PM [1320] to 6:00 AM [360])
    // Open if current >= 1320 (e.g. 11:00 PM) OR current <= 360 (e.g. 2:00 AM, 5:30 AM)
    isOpen = currentMinutes >= startMin || currentMinutes <= endMin;
  }

  return {
    isOpen,
    is24x7: false,
    label: isOpen ? "OPEN NOW" : "CLOSED",
    displayTimings,
  };
}

export interface HealthcareCategoryLike {
  category?: string | null;
  facilityType?: string | null;
  is24x7?: boolean;
  hasEmergencyUnit?: boolean;
  status?: string | null;
  isVerified?: boolean;
}

export interface HealthcareCoordinateLike {
  latitude?: number | null;
  longitude?: number | null;
}

export interface HealthcareSearchLike {
  name?: string | null;
  category?: string | null;
  facilityType?: string | null;
  specialty?: string | null;
  description?: string | null;
  address?: string | null;
  location?: string | null;
  ward?: number | string | null;
  services?: readonly string[] | null;
}

/**
 * Validates that a latitude/longitude pair represents a usable geographic point.
 */
export function hasValidCoordinates(
  lat: number | null | undefined,
  lng: number | null | undefined,
): lat is number {
  return (
    typeof lat === "number" &&
    Number.isFinite(lat) &&
    typeof lng === "number" &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

/**
 * Matches a healthcare facility against a filter chip, handling singular/plural
 * database values (e.g. "Hospital" vs "Hospitals") and facilityType consistently.
 */
export function matchesHealthcareCategory(
  facility: HealthcareCategoryLike,
  selectedCategory: string,
): boolean {
  if (!selectedCategory || selectedCategory === "All") return true;
  if (selectedCategory === "24x7 Emergency") {
    const isApproved =
      facility.isVerified !== false &&
      (!facility.status || facility.status === "APPROVED");
    return isApproved && Boolean(facility.is24x7 || facility.hasEmergencyUnit);
  }

  const cat = (facility.category || "").trim().toLowerCase();
  const type = (facility.facilityType || "").trim().toLowerCase();
  const target = selectedCategory.trim().toLowerCase();

  if (
    cat === target &&
    !(target === "hospitals" && type.includes("pet")) &&
    !(target === "clinics" && type.includes("pet"))
  ) {
    return true;
  }

  switch (target) {
    case "hospitals":
      return (
        (cat === "hospital" || cat === "hospitals" || type === "hospital" || type === "hospitals") &&
        !cat.includes("pet") &&
        !type.includes("pet")
      );
    case "pharmacies":
      return cat === "pharmacy" || type === "pharmacy" || type.includes("pharmacy");
    case "clinics":
      return (
        (cat === "clinic" || cat === "clinics" || type === "clinic" || type === "clinics") &&
        !cat.includes("pet") &&
        !type.includes("pet")
      );
    case "diagnostics":
    case "diagnostics & labs":
      return (
        cat === "diagnostic" ||
        cat.includes("diagnostic") ||
        cat.includes("lab") ||
        type.includes("diagnostic") ||
        type.includes("lab")
      );
    case "pet hospitals":
      return (
        cat === "pet hospital" ||
        cat === "pet hospitals" ||
        type === "pet hospital" ||
        type === "pet hospitals"
      );
    case "pet clinics":
      return (
        cat === "pet clinic" ||
        cat === "pet clinics" ||
        type === "pet clinic" ||
        type === "pet clinics"
      );
    default:
      return cat.includes(target) || type.includes(target);
  }
}

/**
 * Matches a healthcare facility against a free-text search query across
 * name, category, type, specialty, description, address, location, ward, and services.
 */
export function matchesHealthcareSearch(
  facility: HealthcareSearchLike,
  searchQuery: string,
  wardInfo?: { name?: string | null; hints?: string | null } | null,
): boolean {
  const q = searchQuery.trim().toLowerCase();
  if (!q) return true;

  const wardStr =
    facility.ward !== undefined && facility.ward !== null
      ? String(facility.ward).trim().toLowerCase()
      : "";
  const wardLabel = wardStr ? `ward ${wardStr}` : "";

  const fields: Array<string | null | undefined> = [
    facility.name,
    facility.category,
    facility.facilityType,
    facility.specialty,
    facility.description,
    facility.address,
    facility.location,
    wardStr,
    wardLabel,
    wardInfo?.name,
    wardInfo?.hints,
  ];

  if (
    fields.some(
      (value) => typeof value === "string" && value.toLowerCase().includes(q),
    )
  ) {
    return true;
  }

  return Boolean(
    facility.services?.some((service) => service.toLowerCase().includes(q)),
  );
}

/**
 * Calculates distance in kilometers between two geographic coordinates using the Haversine formula.
 */
export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Formats distance into a readable string (e.g. "350 m" or "1.2 km").
 */
export function formatDistance(distanceKm: number | null | undefined): string | null {
  if (distanceKm == null || !Number.isFinite(distanceKm) || distanceKm < 0) {
    return null;
  }
  const meters = Math.round(distanceKm * 1000);
  if (meters < 1000) {
    return `${meters} m`;
  }
  return `${distanceKm.toFixed(1)} km`;
}

/**
 * Sorts facilities from nearest to farthest when reference coordinates are available.
 * Facilities missing valid coordinates are placed after those with calculated distances.
 */
export function sortFacilitiesByDistance<T extends HealthcareCoordinateLike>(
  facilities: readonly T[],
  userCoords: { lat: number; lng: number } | null | undefined,
): Array<T & { distanceKm: number | null }> {
  const withDistances = facilities.map((facility) => {
    const distanceKm =
      userCoords &&
      hasValidCoordinates(userCoords.lat, userCoords.lng) &&
      hasValidCoordinates(facility.latitude, facility.longitude)
        ? calculateDistanceKm(
            userCoords.lat,
            userCoords.lng,
            facility.latitude as number,
            facility.longitude as number,
          )
        : null;

    return {
      ...facility,
      distanceKm,
    };
  });

  if (!userCoords || !hasValidCoordinates(userCoords.lat, userCoords.lng)) {
    return withDistances;
  }

  return withDistances.sort((a, b) => {
    if (a.distanceKm !== null && b.distanceKm !== null) {
      return a.distanceKm - b.distanceKm;
    }
    if (a.distanceKm !== null) return -1;
    if (b.distanceKm !== null) return 1;
    return 0;
  });
}

/**
 * Generates a Google Maps directions URL targeting exact facility coordinates when available,
 * or falls back to a facility name/address search when coordinates are missing.
 */
export function getDirectionsUrl(
  lat: number | null | undefined,
  lng: number | null | undefined,
  facilityName?: string,
  address?: string,
): string {
  if (hasValidCoordinates(lat, lng)) {
    const dest = `${lat},${lng}`;
    const query = facilityName ? encodeURIComponent(facilityName) : dest;
    return `https://www.google.com/maps/dir/?api=1&destination=${dest}&destination_place_id=&query=${query}`;
  }
  const searchQuery = [facilityName, address, "Avadi"]
    .filter(Boolean)
    .join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(searchQuery)}`;
}

export const EMERGENCY_CATEGORY_SLOTS = [
  {
    key: "hospital",
    categoryLabel: "Hospital",
    filterCategory: "Hospitals",
    emptyMessage: "No nearby hospital found.",
  },
  {
    key: "pharmacy",
    categoryLabel: "Pharmacy",
    filterCategory: "Pharmacies",
    emptyMessage: "No nearby pharmacy found.",
  },
  {
    key: "clinic",
    categoryLabel: "Clinic",
    filterCategory: "Clinics",
    emptyMessage: "No nearby clinic found.",
  },
  {
    key: "pet_hospital",
    categoryLabel: "Pet Hospital",
    filterCategory: "Pet Hospitals",
    emptyMessage: "No nearby pet hospital found.",
  },
] as const;

export type EmergencyCategoryKey =
  (typeof EMERGENCY_CATEGORY_SLOTS)[number]["key"];

export interface EmergencyCategorySlot<T> {
  key: EmergencyCategoryKey;
  categoryLabel: string;
  filterCategory: string;
  emptyMessage: string;
  facility: (T & { distanceKm: number }) | null;
}

/**
 * Independently picks the single nearest approved facility with valid coordinates
 * for each of the four categories: Hospital, Pharmacy, Clinic, and Pet Hospital.
 * Never substitutes a facility from another category or fabricates missing coordinates.
 */
export function selectNearestEmergencyByCategory<
  T extends HealthcareCategoryLike & HealthcareCoordinateLike,
>(
  facilities: readonly T[],
  userCoords: { lat: number; lng: number } | null | undefined,
): Array<EmergencyCategorySlot<T>> {
  const hasValidUserCoords =
    Boolean(userCoords) &&
    hasValidCoordinates(userCoords?.lat, userCoords?.lng);

  if (!hasValidUserCoords || !userCoords) {
    return EMERGENCY_CATEGORY_SLOTS.map((slot) => ({
      ...slot,
      facility: null,
    }));
  }

  const eligibleWithDistance: Array<T & { distanceKm: number }> = [];
  for (const facility of facilities) {
    const isApproved =
      (!facility.status || facility.status === "APPROVED") &&
      facility.isVerified !== false;
    if (!isApproved) continue;
    if (!hasValidCoordinates(facility.latitude, facility.longitude)) continue;

    const distanceKm = calculateDistanceKm(
      userCoords.lat,
      userCoords.lng,
      facility.latitude as number,
      facility.longitude as number,
    );
    eligibleWithDistance.push({
      ...facility,
      distanceKm,
    });
  }

  return EMERGENCY_CATEGORY_SLOTS.map((slot) => {
    const candidates = eligibleWithDistance.filter((facility) =>
      matchesHealthcareCategory(facility, slot.filterCategory),
    );

    if (candidates.length === 0) {
      return {
        ...slot,
        facility: null,
      };
    }

    let nearest = candidates[0];
    for (let i = 1; i < candidates.length; i++) {
      const candidate = candidates[i];
      const diff = candidate.distanceKm - nearest.distanceKm;
      if (diff < -0.0001) {
        nearest = candidate;
      } else if (Math.abs(diff) <= 0.0001) {
        const candidateEmergency = Boolean(
          candidate.is24x7 || candidate.hasEmergencyUnit,
        );
        const nearestEmergency = Boolean(
          nearest.is24x7 || nearest.hasEmergencyUnit,
        );
        if (candidateEmergency && !nearestEmergency) {
          nearest = candidate;
        }
      }
    }

    return {
      ...slot,
      facility: nearest,
    };
  });
}
