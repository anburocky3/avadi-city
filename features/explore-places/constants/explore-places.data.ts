import {
  Compass,
  GraduationCap,
  Landmark,
  Map,
  MapPin,
  Navigation,
  Star,
  Trees,
} from "lucide-react";
import { PlaceCategory } from "../types";

export const ACCESSIBILITY_FACILITIES = new Set([
  "Wheelchair Access",
  "Accessible Restrooms",
  "Accessible Parking",
]);

export const RATING_INTERPRETATIONS: Record<number, string> = {
  1: "Poor",
  2: "Fair",
  3: "Good",
  4: "Very Good",
  5: "Excellent",
};

export const placeCategories: PlaceCategory[] = [
  { id: "All", name: "All Spots", icon: Compass },
  { id: "Parks & Gardens", name: "Parks & Gardens", icon: Trees },
  { id: "Historical Places", name: "Historical Places", icon: Landmark },
  { id: "Lakes & Nature", name: "Lakes & Nature", icon: MapPin },
  { id: "Cultural & Heritage Places", name: "Heritage", icon: Landmark },
  { id: "Sports & Recreation", name: "Sports", icon: Navigation },
  { id: "Tourist Attractions", name: "Attractions", icon: Star },
  { id: "Public Landmarks", name: "Landmarks", icon: Map },
  { id: "Schools & Colleges", name: "Colleges", icon: GraduationCap },
  {
    id: "Education & Institutions",
    name: "Education & Institutions",
    icon: GraduationCap,
  },
  { id: "Famous Spots", name: "Famous Spots", icon: Landmark },
  { id: "Temples/Places of Worship", name: "Worship", icon: MapPin },
  { id: "Government Offices", name: "Govt Offices", icon: Map },
  {
    id: "Government & Public Services",
    name: "Government & Public Services",
    icon: Landmark,
  },
];

export const EDUCATION_INSTITUTION_TYPES = [
  "Engineering Colleges",
  "Arts and Science Colleges",
  "Schools",
  "Universities",
  "Training Institutes",
  "Educational Research Institutions",
] as const;

export const GOVERNMENT_PUBLIC_SERVICE_TYPES = [
  "Government offices",
  "Taluk offices",
  "RTO offices",
  "Police stations",
  "Post offices",
  "Municipal offices",
  "Revenue offices",
  "Electricity Board (EB) offices",
  "Government service centres",
  "Courts",
  "Collectorate offices",
  "Government hospitals",
] as const;

const EDUCATION_CLASSIFICATION_PATTERNS: RegExp[] = [
  /\bengineering\s+colleges?\b/i,
  /\barts\s*(?:and|&)\s*science\s+colleges?\b/i,
  /\bschools?\b/i,
  /\buniversit(?:y|ies)\b/i,
  /\btraining\s+institutes?\b/i,
  /\beducational\s+research\s+institutions?\b/i,
];

const GOVERNMENT_CLASSIFICATION_PATTERNS: RegExp[] = [
  /\bgovernment\s+offices?\b/i,
  /\btaluk\s+offices?\b/i,
  /\brto\s+offices?\b/i,
  /\bpolice\s+stations?\b/i,
  /\bpost\s+offices?\b/i,
  /\bmunicipal\s+offices?\b/i,
  /\brevenue\s+offices?\b/i,
  /\belectricity\s+board(?:\s*\(eb\))?\s+offices?\b/i,
  /\beb\s+offices?\b/i,
  /\bgovernment\s+service\s+cent(?:re|er)s?\b/i,
  /\bcourts?\b/i,
  /\bcollectorate(?:\s+offices?)?\b/i,
  /\bgovernment\s+hospitals?\b/i,
];

interface SearchablePlaceFields {
  name: string;
  description: string;
  address?: string | null;
  category?: string | null;
  activities?: unknown;
}

function getSearchableActivities(activities: unknown): string[] {
  if (Array.isArray(activities)) {
    return activities.filter((item): item is string => typeof item === "string");
  }
  return [];
}

function getCombinedPlaceText(place: SearchablePlaceFields): string {
  return [
    place.name,
    place.description,
    place.category || "",
    ...getSearchableActivities(place.activities),
  ].join(" ");
}

function matchesClassifiedPlace(
  place: SearchablePlaceFields,
  exactCategories: readonly string[],
  patterns: readonly RegExp[],
): boolean {
  if (place.category && exactCategories.includes(place.category)) {
    return true;
  }
  const combinedText = getCombinedPlaceText(place);
  return patterns.some((pattern) => pattern.test(combinedText));
}

/**
 * Returns true if a place belongs to or is classified under Education & Institutions.
 */
export function isEducationInstitutionPlace(place: SearchablePlaceFields): boolean {
  return matchesClassifiedPlace(
    place,
    ["Education & Institutions", "Schools & Colleges"],
    EDUCATION_CLASSIFICATION_PATTERNS,
  );
}

/**
 * Returns true if a place belongs to or is classified under Government & Public Services.
 */
export function isGovernmentPublicServicePlace(
  place: SearchablePlaceFields,
): boolean {
  return matchesClassifiedPlace(
    place,
    ["Government & Public Services", "Government Offices"],
    GOVERNMENT_CLASSIFICATION_PATTERNS,
  );
}

/**
 * Matches a place against the selected category chip, preserving existing aliases
 * and classification rules without modifying DB records.
 */
export function matchesPlaceCategory(
  place: SearchablePlaceFields,
  selectedCategory: string,
): boolean {
  if (selectedCategory === "All") return true;
  if (place.category === selectedCategory) return true;
  if (
    selectedCategory === "Parks & Gardens" &&
    (place.category === "Parks" || place.category === "Parks & Gardens")
  ) {
    return true;
  }
  if (
    selectedCategory === "Parks" &&
    (place.category === "Parks" || place.category === "Parks & Gardens")
  ) {
    return true;
  }
  if (
    selectedCategory === "Historical Places" &&
    (place.category === "Historical Places" ||
      place.category === "Famous Spots")
  ) {
    return true;
  }
  if (selectedCategory === "Education & Institutions") {
    return isEducationInstitutionPlace(place);
  }
  if (selectedCategory === "Government & Public Services") {
    return isGovernmentPublicServicePlace(place);
  }
  return false;
}

const SEARCH_SYNONYM_MAP: Record<string, RegExp> = {
  "engineering college": /\bengineering\s+colleges?\b/i,
  "engineering colleges": /\bengineering\s+colleges?\b/i,
  "arts and science college": /\barts\s+and\s+science\s+colleges?\b/i,
  "arts and science colleges": /\barts\s+and\s+science\s+colleges?\b/i,
  school: /\bschools?\b/i,
  schools: /\bschools?\b/i,
  university: /\buniversit(?:y|ies)\b/i,
  universities: /\buniversit(?:y|ies)\b/i,
  "training institute": /\btraining\s+institutes?\b/i,
  "training institutes": /\btraining\s+institutes?\b/i,
  "educational research institution":
    /\beducational\s+research\s+institutions?\b/i,
  "educational research institutions":
    /\beducational\s+research\s+institutions?\b/i,
  "government office": /\bgovernment\s+offices?\b/i,
  "government offices": /\bgovernment\s+offices?\b/i,
  "taluk office": /\btaluk\s+offices?\b/i,
  "taluk offices": /\btaluk\s+offices?\b/i,
  "rto office": /\brto\s+offices?\b/i,
  "rto offices": /\brto\s+offices?\b/i,
  "police station": /\bpolice\s+stations?\b/i,
  "police stations": /\bpolice\s+stations?\b/i,
  "post office": /\bpost\s+offices?\b/i,
  "post offices": /\bpost\s+offices?\b/i,
  "municipal office": /\bmunicipal\s+offices?\b/i,
  "municipal offices": /\bmunicipal\s+offices?\b/i,
  "revenue office": /\brevenue\s+offices?\b/i,
  "revenue offices": /\brevenue\s+offices?\b/i,
  "electricity board office": /\belectricity\s+board(?:\s*\(eb\))?\s+offices?\b/i,
  "electricity board offices": /\belectricity\s+board(?:\s*\(eb\))?\s+offices?\b/i,
  "electricity board (eb) office":
    /\belectricity\s+board(?:\s*\(eb\))?\s+offices?\b/i,
  "electricity board (eb) offices":
    /\belectricity\s+board(?:\s*\(eb\))?\s+offices?\b/i,
  "eb office": /\b(?:eb|electricity\s+board(?:\s*\(eb\))?)\s+offices?\b/i,
  "eb offices": /\b(?:eb|electricity\s+board(?:\s*\(eb\))?)\s+offices?\b/i,
  "government service centre": /\bgovernment\s+service\s+cent(?:re|er)s?\b/i,
  "government service centres": /\bgovernment\s+service\s+cent(?:re|er)s?\b/i,
  "government service center": /\bgovernment\s+service\s+cent(?:re|er)s?\b/i,
  "government service centers": /\bgovernment\s+service\s+cent(?:re|er)s?\b/i,
  court: /\bcourts?\b/i,
  courts: /\bcourts?\b/i,
  collectorate: /\bcollectorate(?:\s+offices?)?\b/i,
  "collectorate office": /\bcollectorate(?:\s+offices?)?\b/i,
  "collectorate offices": /\bcollectorate(?:\s+offices?)?\b/i,
  "government hospital": /\bgovernment\s+hospitals?\b/i,
  "government hospitals": /\bgovernment\s+hospitals?\b/i,
};

/**
 * Matches a place against the search query, supporting Education & Institutions,
 * Government & Public Services, and singular/plural classification terms.
 */
export function matchesPlaceSearch(
  place: SearchablePlaceFields,
  searchQuery: string,
): boolean {
  const trimmed = searchQuery.trim();
  if (!trimmed) return true;

  const q = trimmed.toLowerCase();
  const activities = getSearchableActivities(place.activities);

  const directMatch =
    place.name.toLowerCase().includes(q) ||
    place.description.toLowerCase().includes(q) ||
    (place.address ? place.address.toLowerCase().includes(q) : false) ||
    (place.category ? place.category.toLowerCase().includes(q) : false) ||
    activities.some((a) => a.toLowerCase().includes(q));

  if (directMatch) return true;

  if (
    q === "education" ||
    q === "institutions" ||
    q === "education & institutions" ||
    q === "education and institutions"
  ) {
    return isEducationInstitutionPlace(place);
  }

  if (
    q === "government" ||
    q === "govt" ||
    q === "public services" ||
    q === "government & public services" ||
    q === "government and public services"
  ) {
    return isGovernmentPublicServicePlace(place);
  }

  const normalizedHaystack = getCombinedPlaceText(place)
    .toLowerCase()
    .replace(/\s*&\s*/g, " and ");
  const normalizedQuery = q.replace(/\s*&\s*/g, " and ");

  const classificationPattern = SEARCH_SYNONYM_MAP[normalizedQuery];
  if (classificationPattern) {
    return classificationPattern.test(normalizedHaystack);
  }

  return false;
}
