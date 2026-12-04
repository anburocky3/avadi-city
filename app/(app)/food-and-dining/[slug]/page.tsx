import React, { Suspense } from "react";
import Link from "next/link";
import { Metadata } from "next";
import { ArrowLeft, Utensils } from "lucide-react";
import { SkeletonLoader } from "@/components/shared-components";
import { FoodDetailClient } from "@/features/food-and-dining/components/food-detail-client";
import {
  getApprovedFoodSlugRefs,
  getApprovedFoodSpotBySlugOrId,
} from "@/features/food-and-dining/services/food.service";
import { getFoodListingSlug } from "@/lib/food-slugs";
import type { FoodSpot } from "@/features/food-and-dining/types";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;

  try {
    const spot = await getApprovedFoodSpotBySlugOrId(slug);
    if (!spot) {
      return {
        title: "Food Spot Not Found | Avadi City",
        description:
          "The requested food spot could not be found or is not currently available.",
      };
    }

    const shortDesc = spot.description
      ? spot.description.length > 155
        ? `${spot.description.substring(0, 152)}...`
        : spot.description
      : `Discover ${spot.name} in Ward ${spot.ward}, Avadi.`;

    return {
      title: `${spot.name} | ${spot.category || "Food & Dining"} | Avadi City`,
      description: shortDesc,
      openGraph: {
        title: `${spot.name} - Food & Dining in Avadi`,
        description: shortDesc,
        images: spot.imageUrl ? [{ url: spot.imageUrl }] : [],
      },
      twitter: {
        card: "summary_large_image",
        title: `${spot.name} - Food & Dining in Avadi`,
        description: shortDesc,
        images: spot.imageUrl ? [spot.imageUrl] : [],
      },
    };
  } catch {
    return {
      title: "Food & Dining | Avadi City",
      description: "Discover restaurants, cafes, and local eateries in Avadi.",
    };
  }
}

export default async function FoodDetailPage({ params }: PageProps) {
  const { slug } = await params;

  let spot: FoodSpot | null = null;
  let allSpotsForSlug: Array<Pick<FoodSpot, "id" | "name">> = [];
  let hasError = false;

  try {
    const [resolvedSpot, slugRefs] = await Promise.all([
      getApprovedFoodSpotBySlugOrId(slug),
      getApprovedFoodSlugRefs(),
    ]);
    spot = resolvedSpot;
    allSpotsForSlug = slugRefs;
  } catch (err) {
    console.error("Error fetching food spot details:", err);
    hasError = true;
  }

  if (hasError) {
    return (
      <div className="p-4 md:p-6 max-w-lg mx-auto text-center space-y-4 pt-16 pb-24">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-500 mx-auto flex items-center justify-center">
          <Utensils size={32} />
        </div>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
          Unable to Load Food Listing
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
          There was a problem loading this eatery from the database. Please try again.
        </p>
        <div>
          <Link
            href="/food-and-dining"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-primary hover:bg-orange-600 text-white text-xs font-bold transition shadow-sm cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Return to Food &amp; Dining</span>
          </Link>
        </div>
      </div>
    );
  }

  if (!spot) {
    return (
      <div className="p-4 md:p-6 max-w-lg mx-auto text-center space-y-4 pt-16 pb-24">
        <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 mx-auto flex items-center justify-center">
          <Utensils size={32} />
        </div>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
          Food Spot Not Found
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
          The requested eatery could not be found, is pending review, or may
          have been removed.
        </p>
        <div>
          <Link
            href="/food-and-dining"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-primary hover:bg-orange-600 text-white text-xs font-bold transition shadow-sm cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Return to Food &amp; Dining</span>
          </Link>
        </div>
      </div>
    );
  }

  const canonicalSlug = getFoodListingSlug(spot, allSpotsForSlug);

  return (
    <Suspense
      fallback={
        <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-6">
          <div className="h-6 w-36 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
          <div className="h-64 sm:h-80 w-full bg-slate-200 dark:bg-slate-800 rounded-3xl animate-pulse" />
          <SkeletonLoader type="card" count={2} />
        </div>
      }
    >
      <FoodDetailClient spot={spot} canonicalSlug={canonicalSlug} />
    </Suspense>
  );
}
