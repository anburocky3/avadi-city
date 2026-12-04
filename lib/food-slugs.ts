import type { Route } from "next";
import type { FoodSpot } from "@/features/food-and-dining/types";

/**
 * Converts an eatery name into a clean lowercase URL slug segment.
 */
export function slugifyFoodName(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");

  return cleaned || "food-spot";
}

/**
 * Generates the base readable slug for an Avadi eatery (e.g. "Domino's" -> "dominos-avadi").
 */
export function getBaseFoodSlug(name: string): string {
  const base = slugifyFoodName(name);
  if (base === "avadi" || base.startsWith("avadi-") || base.endsWith("-avadi")) {
    return base;
  }
  return `${base}-avadi`;
}

/**
 * Resolves a stable, collision-safe slug for a food listing.
 * Unique shop names get clean readable slugs (`/food-and-dining/dominos-avadi`);
 * duplicate shop names append `--<id>` so every listing always maps deterministically.
 */
export function getFoodListingSlug(
  spot: Pick<FoodSpot, "id" | "name">,
  allSpots?: Array<Pick<FoodSpot, "id" | "name">>,
): string {
  const baseSlug = getBaseFoodSlug(spot.name);
  if (!allSpots || allSpots.length <= 1) {
    return baseSlug;
  }

  const sameBaseCount = allSpots.filter(
    (candidate) => getBaseFoodSlug(candidate.name) === baseSlug,
  ).length;

  return sameBaseCount > 1 ? `${baseSlug}--${spot.id}` : baseSlug;
}

/**
 * Returns the full dedicated detail route path for a Food & Dining listing.
 */
export function getFoodDetailHref(
  spot: Pick<FoodSpot, "id" | "name">,
  allSpots?: Array<Pick<FoodSpot, "id" | "name">>,
): Route {
  return `/food-and-dining/${getFoodListingSlug(spot, allSpots)}` as Route;
}

/**
 * Extracts optional `--<id>` suffix and candidate slug forms from a route `[slug]` parameter.
 */
export function parseFoodRouteParam(rawParam: string): {
  decoded: string;
  explicitId: string | null;
  normalizedSlug: string;
} {
  let decoded = rawParam;
  try {
    decoded = decodeURIComponent(rawParam).trim();
  } catch {
    decoded = rawParam.trim();
  }

  const sepIdx = decoded.lastIndexOf("--");
  const explicitId =
    sepIdx > 0 && sepIdx < decoded.length - 2 ? decoded.slice(sepIdx + 2) : null;
  const normalizedSlug = (explicitId ? decoded.slice(0, sepIdx) : decoded)
    .toLowerCase()
    .trim();

  return { decoded, explicitId, normalizedSlug };
}
