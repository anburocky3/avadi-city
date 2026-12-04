import { cache } from "react";
import { prisma } from "@/lib/prisma";
import {
  getBaseFoodSlug,
  parseFoodRouteParam,
  slugifyFoodName,
} from "@/lib/food-slugs";
import type { FoodSpot } from "@/features/food-and-dining/types";

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=600&auto=format&fit=crop&q=60";

type RawFoodListingRecord = Awaited<
  ReturnType<typeof prisma.foodListing.findMany>
>[number];

function parseFiniteCoord(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim() !== "") {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function mapFoodListingRecord(
  listing: RawFoodListingRecord,
  reviews?: { rating: number | null; count: number },
): FoodSpot {
  let metadata: Record<string, unknown> = {};
  if (listing.additionalDetails) {
    try {
      const parsed: unknown = JSON.parse(listing.additionalDetails);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        metadata = parsed as Record<string, unknown>;
      }
    } catch {
      metadata = {};
    }
  }

  const popularItems = metadata.popularItems;
  const cuisines = metadata.cuisines;
  const isLateNight = metadata.isLateNight;
  const lateNightStartTime = metadata.lateNightStartTime;
  const lateNightEndTime = metadata.lateNightEndTime;
  const menuCardUrl =
    typeof metadata.menuCardUrl === "string" && metadata.menuCardUrl.trim()
      ? metadata.menuCardUrl.trim()
      : null;

  const normalizedFoodType = listing.foodType || "Both Veg & Non-Veg";
  const lowerFoodType = normalizedFoodType.toLowerCase();
  const isPureVeg =
    (lowerFoodType.includes("veg") && !lowerFoodType.includes("non-veg")) ||
    listing.category === "Vegetarian";

  return {
    id: listing.id,
    name: listing.name,
    specialty: listing.category,
    description: listing.description,
    imageUrl: listing.imageUrl || FALLBACK_IMAGE,
    menuCardUrl,
    rating: reviews?.rating ?? null,
    reviewCount: reviews?.count ?? 0,
    ward: listing.ward,
    foodType: normalizedFoodType,
    isVeg: isPureVeg
      ? true
      : lowerFoodType.includes("non-veg") && !lowerFoodType.includes("both")
        ? false
        : undefined,
    isLateNight:
      typeof isLateNight === "boolean"
        ? isLateNight
        : Boolean(
            listing.closingTime?.toLowerCase().includes("midnight") ||
              listing.closingTime?.toLowerCase().includes("am"),
          ),
    openingTime: listing.openingTime,
    closingTime: listing.closingTime,
    lateNightStartTime:
      typeof lateNightStartTime === "string" ? lateNightStartTime : null,
    lateNightEndTime:
      typeof lateNightEndTime === "string" ? lateNightEndTime : null,
    lateNightDining: metadata.lateNightDining === true,
    lateNightTakeaway: metadata.lateNightTakeaway === true,
    lateNightDelivery: metadata.lateNightDelivery === true,
    homeDelivery: metadata.homeDelivery === true,
    takeaway: metadata.takeaway === true,
    dineIn: metadata.dineIn === undefined ? true : Boolean(metadata.dineIn),
    timing:
      [listing.openingTime, listing.closingTime].filter(Boolean).join(" – ") ||
      "Open Today",
    address: listing.address,
    areaLandmark:
      typeof metadata.areaLandmark === "string" && metadata.areaLandmark.trim()
        ? metadata.areaLandmark.trim()
        : null,
    latitude: parseFiniteCoord(metadata.latitude),
    longitude: parseFiniteCoord(metadata.longitude),
    priceRange: listing.priceRange || null,
    phone: listing.phone,
    email:
      typeof metadata.email === "string" && metadata.email.trim()
        ? metadata.email.trim()
        : null,
    website: listing.website || null,
    socialLink:
      typeof metadata.socialLink === "string" && metadata.socialLink.trim()
        ? metadata.socialLink.trim()
        : null,
    category: listing.category,
    status: listing.status,
    createdAt: listing.createdAt.toISOString(),
    popularItems: Array.isArray(popularItems)
      ? popularItems.filter((item): item is string => typeof item === "string")
      : [],
    cuisines: typeof cuisines === "string" ? cuisines : undefined,
  };
}

export const getApprovedFoodListings = cache(async (): Promise<FoodSpot[]> => {
  const [listings, reviewStats] = await Promise.all([
    prisma.foodListing.findMany({
      where: { status: "APPROVED" },
      orderBy: { createdAt: "desc" },
    }),
    prisma.foodReview.groupBy({
      by: ["shopId"],
      _avg: { rating: true },
      _count: { id: true },
    }),
  ]);
  const reviewMap = new Map(
    reviewStats.map((stats) => [
      stats.shopId,
      {
        rating:
          stats._avg.rating === null
            ? null
            : Number(stats._avg.rating.toFixed(1)),
        count: stats._count.id,
      },
    ]),
  );

  return listings.map((listing) =>
    mapFoodListingRecord(listing, reviewMap.get(listing.id)),
  );
});

export const getApprovedFoodSlugRefs = cache(
  async (): Promise<Array<{ id: string; name: string }>> => {
    return prisma.foodListing.findMany({
      where: { status: "APPROVED" },
      select: { id: true, name: true },
      orderBy: { createdAt: "desc" },
    });
  },
);

/**
 * Resolves a single approved Food & Dining listing from a route `[slug]` parameter
 * (matching direct record ID, `<slug>--<id>`, `<slug>-<id>`, or clean eatery slug).
 */
export const getApprovedFoodSpotBySlugOrId = cache(async (
  rawParam: string,
): Promise<FoodSpot | null> => {
  const { decoded, explicitId, normalizedSlug } = parseFoodRouteParam(rawParam);
  if (!decoded) return null;

  const lookupReviewStat = async (shopId: string) => {
    const agg = await prisma.foodReview.aggregate({
      where: { shopId },
      _avg: { rating: true },
      _count: { id: true },
    });
    return {
      rating:
        agg._count.id > 0 && agg._avg.rating !== null
          ? Number(agg._avg.rating.toFixed(1))
          : null,
      count: agg._count.id || 0,
    };
  };

  // 1. Direct ID or explicit `--<id>` database lookup first
  const candidateIds = [explicitId, decoded].filter(
    (v): v is string => Boolean(v && v.trim()),
  );

  if (candidateIds.length > 0) {
    const directRecord = await prisma.foodListing.findFirst({
      where: {
        id: { in: candidateIds },
        status: "APPROVED",
      },
    });
    if (directRecord) {
      const stat = await lookupReviewStat(directRecord.id);
      return mapFoodListingRecord(directRecord, stat);
    }
  }

  // 2. Match approved database listings by slug (clean URLs like /food-and-dining/dominos-avadi)
  const approvedListings = await prisma.foodListing.findMany({
    where: { status: "APPROVED" },
    orderBy: { createdAt: "desc" },
  });

  const dbMatch = approvedListings.find((item) => {
    const base = getBaseFoodSlug(item.name);
    const plain = slugifyFoodName(item.name);
    return (
      base === normalizedSlug ||
      plain === normalizedSlug ||
      decoded === `${base}-${item.id}`
    );
  });

  if (dbMatch) {
    const stat = await lookupReviewStat(dbMatch.id);
    return mapFoodListingRecord(dbMatch, stat);
  }

  return null;
});
