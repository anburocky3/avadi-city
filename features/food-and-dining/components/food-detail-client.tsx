/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  MapPin,
  Clock,
  Navigation,
  Phone,
  Star,
  Share2,
  Sparkles,
  Globe,
  Mail,
  MessageSquare,
  Send,
  CheckCircle2,
  Heart,
  Moon,
  Utensils,
  ImageIcon,
  ExternalLink,
  X,
} from "lucide-react";

import { useAuth } from "@/features/auth/hooks/useAuth";
import useToast from "@/hooks/useToast";
import { timeAgo } from "@/utils/helper";
import { isShopOpenNow } from "@/lib/food-discovery";
import { buildGoogleMapsDirectionsUrl } from "@/lib/coordinates";
import { getWardName } from "@/data/wards";
import { FoodReviewItem, FoodSpot } from "../types";
import { IceCreamSymbol, NonVegSymbol, VegSymbol } from "./food-icons";

interface FoodDetailClientProps {
  spot: FoodSpot;
  canonicalSlug: string;
}

const RATING_INTERPRETATIONS: Record<number, string> = {
  1: "Poor",
  2: "Fair",
  3: "Good",
  4: "Very Good",
  5: "Excellent",
};

function sanitizeExternalUrl(url: string | null | undefined): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  if (/^(?:javascript|data|vbscript):/i.test(trimmed)) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export const FoodDetailClient: React.FC<FoodDetailClientProps> = ({
  spot,
  canonicalSlug,
}) => {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const toast = useToast();

  const [activeImage, setActiveImage] = useState<string>(spot.imageUrl);
  const [isImageLoading, setIsImageLoading] = useState(true);
  const [menuPreviewOpen, setMenuPreviewOpen] = useState(false);

  // Favorite state synced with /api/foods/favorites
  const [isFavorited, setIsFavorited] = useState(false);
  const [isTogglingFavorite, setIsTogglingFavorite] = useState(false);

  // Reviews state synced with /api/foods/reviews
  const [reviewStats, setReviewStats] = useState<{
    averageRating: number | null;
    reviewCount: number;
  }>({
    averageRating: spot.rating ?? null,
    reviewCount: spot.reviewCount ?? 0,
  });
  const [spotReviews, setSpotReviews] = useState<FoodReviewItem[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [userExistingReview, setUserExistingReview] =
    useState<FoodReviewItem | null>(null);
  const [inputRating, setInputRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [inputReviewText, setInputReviewText] = useState("");
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  const shopIdStr = String(spot.id);
  const wardName = getWardName(spot.ward);
  const isOpenNow = useMemo(() => isShopOpenNow(spot), [spot]);

  // Gallery images: primary shop image + optional menu card image
  const galleryImages = useMemo(() => {
    const items: Array<{ url: string; label: string }> = [];
    if (spot.imageUrl) {
      items.push({ url: spot.imageUrl, label: "Shop Photo" });
    }
    if (spot.menuCardUrl && spot.menuCardUrl !== spot.imageUrl) {
      items.push({ url: spot.menuCardUrl, label: "Menu Card" });
    }
    return items;
  }, [spot.imageUrl, spot.menuCardUrl]);

  const hasValidCoordinates =
    typeof spot.latitude === "number" &&
    Number.isFinite(spot.latitude) &&
    typeof spot.longitude === "number" &&
    Number.isFinite(spot.longitude);

  const directionsUrl = useMemo(() => {
    return buildGoogleMapsDirectionsUrl({
      name: spot.name,
      area: spot.areaLandmark || wardName,
      latitude: spot.latitude,
      longitude: spot.longitude,
    });
  }, [spot.name, spot.areaLandmark, wardName, spot.latitude, spot.longitude]);

  const cuisineList = useMemo(() => {
    if (!spot.cuisines) return [];
    return spot.cuisines
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);
  }, [spot.cuisines]);

  const serviceOptions = useMemo(() => {
    const badges: string[] = [];
    if (spot.dineIn) badges.push("Dine-In");
    if (spot.takeaway) badges.push("Takeaway");
    if (spot.homeDelivery) badges.push("Home Delivery");
    if (spot.lateNightDining) badges.push("Late-Night Dining");
    if (spot.lateNightTakeaway) badges.push("Late-Night Takeaway");
    if (spot.lateNightDelivery) badges.push("Late-Night Delivery");
    return badges;
  }, [
    spot.dineIn,
    spot.takeaway,
    spot.homeDelivery,
    spot.lateNightDining,
    spot.lateNightTakeaway,
    spot.lateNightDelivery,
  ]);

  const safeWebsiteUrl = useMemo(
    () => sanitizeExternalUrl(spot.website),
    [spot.website],
  );
  const safeSocialUrl = useMemo(() => {
    const candidate = sanitizeExternalUrl(spot.socialLink);
    if (candidate && candidate === safeWebsiteUrl) return null;
    return candidate;
  }, [spot.socialLink, safeWebsiteUrl]);

  // Track Recently Viewed on mount / direct URL open
  useEffect(() => {
    try {
      const existingRaw = localStorage.getItem("avadi_food_recently_viewed");
      const parsed = existingRaw ? JSON.parse(existingRaw) : [];
      const list = Array.isArray(parsed) ? parsed.map(String) : [];
      const updated = [
        shopIdStr,
        ...list.filter((id) => id !== shopIdStr),
      ].slice(0, 10);
      localStorage.setItem(
        "avadi_food_recently_viewed",
        JSON.stringify(updated),
      );
    } catch {
      // Non-blocking storage fallback
    }

    if (isAuthenticated) {
      fetch("/api/foods/recently-viewed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ shopId: shopIdStr }),
      }).catch(() => {});
    }
  }, [shopIdStr, isAuthenticated]);

  // Fetch Favorite status
  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    const loadFavoriteStatus = async () => {
      try {
        const res = await fetch("/api/foods/favorites", {
          credentials: "include",
        });
        if (!res.ok) return;
        const json = await res.json();
        if (
          active &&
          json.success &&
          Array.isArray(json.favoritedShopIds)
        ) {
          setIsFavorited(
            json.favoritedShopIds.map(String).includes(shopIdStr),
          );
        }
      } catch {
        // Non-blocking
      }
    };
    void loadFavoriteStatus();
    return () => {
      active = false;
    };
  }, [shopIdStr, isAuthenticated]);

  // Fetch Reviews
  const loadReviewsData = useCallback(async () => {
    const res = await fetch(`/api/foods/reviews?shopId=${shopIdStr}`, {
      credentials: "include",
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json.success && json.data ? json.data : null;
  }, [shopIdStr]);

  const fetchReviews = useCallback(async () => {
    setReviewsLoading(true);
    try {
      const data = await loadReviewsData();
      if (data) {
        setSpotReviews(data.reviews || []);
        setUserExistingReview(data.userReview || null);
        if (data.stats) {
          setReviewStats({
            averageRating: data.stats.averageRating ?? null,
            reviewCount: data.stats.reviewCount ?? 0,
          });
        }
      }
    } catch {
      // Non-blocking
    } finally {
      setReviewsLoading(false);
    }
  }, [loadReviewsData]);

  useEffect(() => {
    let active = true;
    loadReviewsData()
      .then((data) => {
        if (active && data) {
          setSpotReviews(data.reviews || []);
          setUserExistingReview(data.userReview || null);
          if (data.stats) {
            setReviewStats({
              averageRating: data.stats.averageRating ?? null,
              reviewCount: data.stats.reviewCount ?? 0,
            });
          }
        }
      })
      .catch(() => {
        // Non-blocking
      })
      .finally(() => {
        if (active) setReviewsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadReviewsData]);

  const handleToggleFavorite = async () => {
    if (!isAuthenticated) {
      toast.error("Please sign in to save your favorite food spots.");
      router.push(`/login?redirect=/food-and-dining/${canonicalSlug}`);
      return;
    }

    if (isTogglingFavorite) return;
    const prevFav = isFavorited;
    setIsFavorited(!prevFav);
    setIsTogglingFavorite(true);

    try {
      const res = await fetch("/api/foods/favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ shopId: shopIdStr }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setIsFavorited(Boolean(json.favorited));
        if (json.favorited) {
          toast.success("Saved to your favorites.");
        } else {
          toast.info("Removed from favorites.");
        }
      } else {
        setIsFavorited(prevFav);
        toast.error(json.message || "Unable to save this shop.");
      }
    } catch {
      setIsFavorited(prevFav);
      toast.error("Unable to save this shop. Please try again.");
    } finally {
      setIsTogglingFavorite(false);
    }
  };

  const handleShare = async () => {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const shareUrl = `${origin}/food-and-dining/${canonicalSlug}`;
    const shareTitle = `${spot.name} | Avadi Food & Dining`;
    const shareText =
      spot.description && spot.description.length > 120
        ? `${spot.description.substring(0, 117)}...`
        : spot.description || `Check out ${spot.name} in Avadi!`;

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === "AbortError") return;
      }
    }

    if (typeof navigator !== "undefined" && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        toast.success("Link copied successfully!");
        return;
      } catch {
        // Fallback below
      }
    }

    try {
      const textArea = document.createElement("textarea");
      textArea.value = shareUrl;
      textArea.style.position = "fixed";
      textArea.style.left = "-999999px";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      const copied = document.execCommand("copy");
      document.body.removeChild(textArea);
      if (copied) {
        toast.success("Link copied successfully!");
      } else {
        toast.error("Unable to share link.");
      }
    } catch {
      toast.error("Unable to share link.");
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isAuthenticated) {
      toast.error("Please log in before submitting a review.");
      router.push(`/login?redirect=/food-and-dining/${canonicalSlug}`);
      return;
    }

    if (!inputRating || inputRating < 1 || inputRating > 5) {
      toast.error("Please select a star rating between 1 and 5 stars.");
      return;
    }

    setIsSubmittingReview(true);
    try {
      const res = await fetch("/api/foods/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          shopId: shopIdStr,
          rating: inputRating,
          reviewText: inputReviewText.trim() || null,
        }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        toast.success(
          json.message || "Your review has been submitted successfully.",
        );
        setInputRating(0);
        setInputReviewText("");
        await fetchReviews();
      } else {
        toast.error(
          json.message || "Unable to submit your review. Please try again.",
        );
      }
    } catch {
      toast.error(
        "Unable to submit your review. Please check your network and try again.",
      );
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const renderDietaryBadge = () => {
    if (spot.foodType === "Veg" || spot.isVeg === true) {
      return (
        <span className="bg-emerald-50/95 text-emerald-800 dark:bg-emerald-950/90 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 font-black text-xs px-3 py-1.5 rounded-full shadow-lg flex items-center gap-1.5">
          <VegSymbol className="w-3.5 h-3.5" />
          <span>PURE VEG</span>
        </span>
      );
    }
    if (spot.foodType === "Non-Veg" || spot.isVeg === false) {
      return (
        <span className="bg-rose-50/95 text-rose-800 dark:bg-rose-950/90 dark:text-rose-300 border border-rose-300 dark:border-rose-700 font-black text-xs px-3 py-1.5 rounded-full shadow-lg flex items-center gap-1.5">
          <NonVegSymbol className="w-3.5 h-3.5" />
          <span>NON-VEG</span>
        </span>
      );
    }
    if (spot.foodType === "Ice Cream" || spot.category === "Ice Cream") {
      return (
        <span className="bg-purple-50/95 text-purple-800 dark:bg-purple-950/90 dark:text-purple-300 border border-purple-300 dark:border-purple-700 font-black text-xs px-3 py-1.5 rounded-full shadow-lg flex items-center gap-1.5">
          <IceCreamSymbol className="w-3.5 h-3.5" />
          <span>ICE CREAM &amp; DESSERT</span>
        </span>
      );
    }
    return (
      <span className="bg-slate-900/85 text-white font-black text-xs px-3 py-1.5 rounded-full shadow-lg">
        {spot.foodType || "Veg & Non-Veg"}
      </span>
    );
  };

  const displayHours =
    spot.openingTime && spot.closingTime
      ? `${spot.openingTime} – ${spot.closingTime}`
      : spot.timing || "Timings vary";

  const lateNightHours =
    spot.isLateNight && (spot.lateNightStartTime || spot.lateNightEndTime)
      ? [spot.lateNightStartTime, spot.lateNightEndTime]
          .filter(Boolean)
          .join(" – ")
      : null;

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-6 pb-24">
      {/* Navigation Header */}
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/food-and-dining"
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-400 hover:text-primary transition"
        >
          <ArrowLeft size={16} />
          <span>Back to Food &amp; Dining</span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleFavorite}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl border text-xs font-bold transition shadow-xs cursor-pointer active:scale-98 ${
              isFavorited
                ? "bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-rose-400 hover:text-rose-500"
            }`}
            aria-label={isFavorited ? "Remove from favorites" : "Save shop"}
          >
            <Heart
              size={14}
              className={
                isFavorited
                  ? "fill-rose-500 text-rose-500"
                  : "text-rose-500"
              }
            />
            <span>{isFavorited ? "Saved" : "Save"}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-300 hover:border-primary hover:text-primary transition shadow-xs cursor-pointer active:scale-98"
            title="Share this eatery"
          >
            <Share2 size={14} className="text-primary" />
            <span>Share</span>
          </button>
        </div>
      </div>

      {/* Main Cover Card */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        {/* Main Hero Image */}
        <div className="relative h-64 sm:h-80 md:h-96 w-full bg-slate-100 dark:bg-slate-950 overflow-hidden">
          {isImageLoading && (
            <div className="absolute inset-0 bg-slate-200 dark:bg-slate-800 animate-pulse" />
          )}
          <img
            src={activeImage}
            alt={spot.name}
            onLoad={() => setIsImageLoading(false)}
            onError={() => setIsImageLoading(false)}
            className={`w-full h-full object-cover transition-opacity duration-300 ${
              isImageLoading ? "opacity-0" : "opacity-100"
            }`}
          />

          {/* Top-Left Badges */}
          <div className="absolute top-4 left-4 flex flex-wrap gap-2">
            <span className="bg-slate-900/85 backdrop-blur-md text-white font-black text-xs px-3.5 py-1.5 rounded-full shadow-lg">
              Ward {spot.ward}
            </span>
            {isOpenNow ? (
              <span className="bg-emerald-600/95 backdrop-blur-md text-white font-black text-xs px-3 py-1.5 rounded-full shadow-lg flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                <span>Open Now</span>
              </span>
            ) : (
              <span className="bg-slate-900/85 backdrop-blur-md text-slate-200 font-bold text-xs px-3 py-1.5 rounded-full shadow-lg flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                <span>Closed</span>
              </span>
            )}
            {spot.isLateNight && (
              <span className="bg-indigo-950/90 backdrop-blur-md border border-indigo-500/40 text-indigo-200 font-black text-xs px-3 py-1.5 rounded-full shadow-lg flex items-center gap-1">
                <Moon size={12} className="text-amber-300" />
                <span>Late Night</span>
              </span>
            )}
          </div>

          {/* Top-Right Badges */}
          <div className="absolute top-4 right-4 flex flex-wrap items-center justify-end gap-2 max-w-[75%]">
            {renderDietaryBadge()}

            {reviewStats.reviewCount > 0 &&
              reviewStats.averageRating !== null && (
                <span className="bg-amber-500 text-slate-950 px-3 py-1.5 rounded-full text-xs font-black flex items-center shadow-lg">
                  <Star
                    size={13}
                    className="fill-slate-950 text-slate-950 mr-1"
                  />
                  <span>{reviewStats.averageRating.toFixed(1)}</span>
                  <span className="ml-1 text-[10px] font-bold opacity-80">
                    ({reviewStats.reviewCount})
                  </span>
                </span>
              )}
          </div>
        </div>

        {/* Shop & Menu Card Image Switcher */}
        {galleryImages.length > 1 && (
          <div className="p-3 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto scrollbar-none">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-2 shrink-0 flex items-center gap-1">
              <ImageIcon size={13} />
              <span>Photos ({galleryImages.length}):</span>
            </div>
            {galleryImages.map((img) => (
              <button
                key={img.url}
                type="button"
                onClick={() => {
                  if (activeImage !== img.url) {
                    setIsImageLoading(true);
                    setActiveImage(img.url);
                  }
                }}
                className={`flex items-center gap-2 pr-3 pl-1 py-1 rounded-xl border-2 shrink-0 transition-all cursor-pointer bg-white dark:bg-slate-900 ${
                  activeImage === img.url
                    ? "border-primary shadow-md"
                    : "border-transparent opacity-75 hover:opacity-100"
                }`}
              >
                <img
                  src={img.url}
                  alt={img.label}
                  className="w-14 h-10 rounded-lg object-cover"
                />
                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  {img.label}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Header Details Body */}
        <div className="p-5 sm:p-7 space-y-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/50 border border-orange-200/60 dark:border-orange-800/60 px-3 py-1 rounded-full">
                {spot.category || spot.specialty || "Food & Dining"}
              </span>
              {spot.priceRange && (
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-full">
                  {spot.priceRange}
                </span>
              )}
              <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold flex items-center">
                <Clock size={13} className="mr-1 text-primary shrink-0" />
                {displayHours}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white leading-tight">
              {spot.name}
            </h1>

            {(spot.areaLandmark || wardName) && (
              <p className="text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 pt-0.5">
                <MapPin size={14} className="text-primary shrink-0" />
                <span>
                  {spot.areaLandmark || wardName} · Ward {spot.ward}
                </span>
              </p>
            )}
          </div>

          {/* Primary Actions: Directions, Call, Website, Favorite */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            {directionsUrl ? (
              <a
                href={directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="py-3 px-3 bg-orange-600 hover:bg-orange-700 text-white rounded-2xl font-bold text-xs flex items-center justify-center space-x-1.5 transition shadow-sm cursor-pointer active:scale-98"
              >
                <Navigation size={14} />
                <span>Get Directions</span>
              </a>
            ) : (
              <button
                type="button"
                disabled
                title="Exact map coordinates were not provided for this listing"
                className="py-3 px-3 bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 rounded-2xl font-bold text-xs flex items-center justify-center space-x-1.5 cursor-not-allowed border border-slate-200 dark:border-slate-800"
              >
                <Navigation size={14} />
                <span>Coordinates Unavailable</span>
              </button>
            )}

            {spot.phone ? (
              <a
                href={`tel:${spot.phone}`}
                className="py-3 px-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-2xl font-bold text-xs flex items-center justify-center space-x-1.5 transition shadow-2xs cursor-pointer active:scale-98"
              >
                <Phone size={14} className="text-primary shrink-0" />
                <span className="truncate">Call ({spot.phone})</span>
              </a>
            ) : null}

            <button
              type="button"
              onClick={handleToggleFavorite}
              className={`py-3 px-3 rounded-2xl font-bold text-xs flex items-center justify-center space-x-1.5 transition shadow-2xs cursor-pointer active:scale-98 border ${
                isFavorited
                  ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400"
                  : "bg-slate-100 dark:bg-slate-800 border-transparent text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
              }`}
            >
              <Heart
                size={14}
                className={
                  isFavorited
                    ? "fill-rose-500 text-rose-500"
                    : "text-rose-500"
                }
              />
              <span>{isFavorited ? "Saved Spot" : "Save Spot"}</span>
            </button>

            {safeWebsiteUrl ? (
              <a
                href={safeWebsiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="py-3 px-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-2xl font-bold text-xs flex items-center justify-center space-x-1.5 transition shadow-2xs cursor-pointer active:scale-98"
              >
                <Globe size={14} />
                <span>Website</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={handleShare}
                className="py-3 px-3 bg-orange-50 dark:bg-orange-950/40 hover:bg-orange-500 border border-orange-200/80 dark:border-orange-800/80 hover:border-orange-500 text-orange-600 dark:text-orange-400 hover:text-white rounded-2xl font-bold text-xs flex items-center justify-center space-x-1.5 transition shadow-2xs cursor-pointer active:scale-98"
              >
                <Share2 size={14} />
                <span>Share Link</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Description, Address, Location & Hours Overview */}
      <div className="p-6 sm:p-7 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
        <div>
          <h2 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider mb-2">
            About This Food Spot
          </h2>
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed font-medium">
            {spot.description}
          </p>
        </div>

        {/* Saved Address, Area / Street, Ward & Exact Coordinates */}
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800/80 flex items-start space-x-3">
          <MapPin size={18} className="text-primary shrink-0 mt-0.5" />
          <div className="space-y-1 min-w-0 flex-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
              Full Address &amp; Municipal Location
            </span>
            <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 leading-normal">
              {spot.address || `Ward ${spot.ward} (${wardName}), Avadi`}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-0.5">
              {spot.areaLandmark && (
                <span>Street / Area: {spot.areaLandmark}</span>
              )}
              <span>
                Ward {spot.ward} ({wardName})
              </span>
              {hasValidCoordinates && (
                <span className="font-mono text-[11px] bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                  {spot.latitude!.toFixed(5)}, {spot.longitude!.toFixed(5)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Hours, Category/Dietary, Contact & Service Details Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Clock size={12} className="text-primary" />
              <span>Opening &amp; Closing Hours</span>
            </span>
            <p className="text-xs font-black text-slate-900 dark:text-white">
              {displayHours}
            </p>
            {lateNightHours && (
              <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1 pt-0.5">
                <Moon size={11} />
                <span>Late Night: {lateNightHours}</span>
              </p>
            )}
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
              <Utensils size={12} className="text-amber-500" />
              <span>Category &amp; Dietary Info</span>
            </span>
            <p className="text-xs font-black text-slate-900 dark:text-white">
              {spot.category || spot.specialty}
              {spot.foodType ? ` · ${spot.foodType}` : ""}
            </p>
            {spot.priceRange && (
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Price Range: {spot.priceRange}
              </p>
            )}
          </div>

          {(spot.phone || spot.email) && (
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                <Phone size={12} className="text-emerald-500" />
                <span>Contact Details</span>
              </span>
              {spot.phone && (
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Phone:{" "}
                  <a
                    href={`tel:${spot.phone}`}
                    className="text-primary hover:underline"
                  >
                    {spot.phone}
                  </a>
                </p>
              )}
              {spot.email && (
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1 truncate">
                  <Mail size={12} className="text-slate-400 shrink-0" />
                  <a
                    href={`mailto:${spot.email}`}
                    className="hover:text-primary truncate"
                  >
                    {spot.email}
                  </a>
                </p>
              )}
            </div>
          )}

          {(safeWebsiteUrl || safeSocialUrl) && (
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 space-y-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                <Globe size={12} className="text-sky-500" />
                <span>Online Links</span>
              </span>
              {safeWebsiteUrl && (
                <a
                  href={safeWebsiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-bold text-primary hover:underline flex items-center gap-1 truncate"
                >
                  <ExternalLink size={12} className="shrink-0" />
                  <span className="truncate">{safeWebsiteUrl}</span>
                </a>
              )}
              {safeSocialUrl && (
                <a
                  href={safeSocialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-bold text-primary hover:underline flex items-center gap-1 truncate"
                >
                  <ExternalLink size={12} className="shrink-0" />
                  <span className="truncate">{safeSocialUrl}</span>
                </a>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Cuisines & Dining Services */}
      {(cuisineList.length > 0 || serviceOptions.length > 0) && (
        <div className="p-6 sm:p-7 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          {cuisineList.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                Cuisines Served
              </h2>
              <div className="flex flex-wrap gap-2">
                {cuisineList.map((cuisine) => (
                  <span
                    key={cuisine}
                    className="px-3.5 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border border-orange-200/60 dark:border-orange-800/60 text-xs font-bold"
                  >
                    {cuisine}
                  </span>
                ))}
              </div>
            </div>
          )}

          {serviceOptions.length > 0 && (
            <div
              className={`space-y-2.5 ${
                cuisineList.length > 0
                  ? "pt-3 border-t border-slate-100 dark:border-slate-800"
                  : ""
              }`}
            >
              <h2 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                Service Availability
              </h2>
              <div className="flex flex-wrap gap-2">
                {serviceOptions.map((service) => (
                  <span
                    key={service}
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60 text-xs font-bold flex items-center gap-1.5"
                  >
                    <CheckCircle2 size={12} />
                    <span>{service}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Popular Items & Menu Section (Popular Dishes + Menu Card Image + Itemized Menu) */}
      {((spot.popularItems && spot.popularItems.length > 0) ||
        spot.menuCardUrl ||
        (spot.menu && spot.menu.length > 0)) && (
        <div className="p-6 sm:p-7 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
          {spot.popularItems && spot.popularItems.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles size={15} className="text-amber-500" />
                <span>Popular Dishes &amp; Specialties</span>
              </h2>
              <div className="flex flex-wrap gap-2">
                {Array.from(new Set(spot.popularItems)).map((item) => (
                  <span
                    key={item}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>
          )}

          {spot.menuCardUrl && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                  <ImageIcon size={15} className="text-primary" />
                  <span>Menu Card</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setMenuPreviewOpen(true)}
                  className="text-xs font-bold text-primary hover:underline cursor-pointer"
                >
                  View Full Size
                </button>
              </div>
              <button
                type="button"
                onClick={() => setMenuPreviewOpen(true)}
                className="w-full overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 block cursor-zoom-in group"
              >
                <img
                  src={spot.menuCardUrl}
                  alt={`${spot.name} menu card`}
                  className="w-full max-h-96 object-contain mx-auto group-hover:scale-[1.01] transition-transform duration-200"
                />
              </button>
            </div>
          )}

          {spot.menu && spot.menu.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                Menu &amp; Prices
              </h2>
              <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
                {spot.menu.map((item) => (
                  <div
                    key={item.name}
                    className="p-3.5 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center space-x-2">
                      {item.isVeg ? (
                        <VegSymbol className="w-4 h-4" />
                      ) : spot.foodType === "Ice Cream" ? (
                        <IceCreamSymbol className="w-4 h-4" />
                      ) : (
                        <NonVegSymbol className="w-4 h-4" />
                      )}
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        {item.name}
                      </span>
                    </div>
                    <span className="font-black text-slate-900 dark:text-white text-sm">
                      ₹{item.price}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Ratings & Reviews Section */}
      <div className="p-6 sm:p-7 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <MessageSquare size={18} className="text-primary" />
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
              Ratings &amp; Reviews
            </h2>
          </div>

          <div>
            {reviewStats.reviewCount > 0 &&
            reviewStats.averageRating !== null ? (
              <span className="text-xs sm:text-sm font-black text-amber-600 dark:text-amber-400 flex items-center gap-1">
                <Star size={15} className="fill-amber-400 text-amber-400" />
                <span>
                  {reviewStats.averageRating.toFixed(1)}/5 ·{" "}
                  {reviewStats.reviewCount}{" "}
                  {reviewStats.reviewCount === 1 ? "Review" : "Reviews"}
                </span>
              </span>
            ) : (
              <span className="text-xs font-semibold text-slate-400">
                No reviews yet
              </span>
            )}
          </div>
        </div>

        {!isAuthenticated ? (
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs gap-3">
            <span className="text-slate-600 dark:text-slate-400 font-medium">
              Want to share your review? Sign in to rate this food spot.
            </span>
            <button
              type="button"
              onClick={() =>
                router.push(
                  `/login?redirect=/food-and-dining/${canonicalSlug}`,
                )
              }
              className="px-4 py-2 bg-primary text-white rounded-xl font-bold hover:bg-orange-600 transition cursor-pointer shrink-0"
            >
              Sign In
            </button>
          </div>
        ) : userExistingReview ? (
          <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 flex items-start space-x-3">
            <CheckCircle2
              size={18}
              className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
            />
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                You have already reviewed this eatery.
              </p>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                Thank you for sharing your dining experience with Avadi!
              </p>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmitReview}
            className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                Your Rating *
              </label>
              <div className="flex items-center space-x-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setInputRating(star)}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    className="p-1 hover:scale-125 transition cursor-pointer text-amber-500"
                    aria-label={`${star} star - ${RATING_INTERPRETATIONS[star]}`}
                  >
                    <Star
                      size={24}
                      className={
                        star <= (hoverRating || inputRating)
                          ? "fill-amber-400 text-amber-400"
                          : "text-slate-300 dark:text-slate-600"
                      }
                    />
                  </button>
                ))}
                <span className="text-xs font-bold text-slate-600 dark:text-slate-400 ml-2">
                  {(hoverRating || inputRating) > 0
                    ? `${hoverRating || inputRating} star${
                        (hoverRating || inputRating) > 1 ? "s" : ""
                      } — ${RATING_INTERPRETATIONS[hoverRating || inputRating]}`
                    : "Select rating (1 to 5 stars)"}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                Write Your Review
              </label>
              <textarea
                rows={3}
                value={inputReviewText}
                onChange={(e) => setInputReviewText(e.target.value)}
                placeholder="Share what you ordered, taste, hygiene, or delivery experience..."
                maxLength={2000}
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <div className="flex justify-end">
                <span className="text-[10px] text-slate-400">
                  {inputReviewText.length} / 2000
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmittingReview}
              className="w-full py-3 bg-primary hover:bg-orange-600 text-white rounded-xl text-xs font-black transition flex items-center justify-center space-x-1.5 disabled:opacity-50 cursor-pointer shadow-sm active:scale-98"
            >
              <Send size={14} />
              <span>
                {isSubmittingReview ? "Submitting Review..." : "Submit Review"}
              </span>
            </button>
          </form>
        )}

        {/* Reviews List */}
        <div className="space-y-3">
          {reviewsLoading ? (
            <div className="p-5 text-center text-xs text-slate-400 animate-pulse">
              Loading reviews...
            </div>
          ) : spotReviews.length > 0 ? (
            spotReviews.map((rev) => (
              <div
                key={rev.id}
                className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-2 shadow-2xs"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2.5">
                    {rev.userAvatar ? (
                      <img
                        src={rev.userAvatar}
                        alt={rev.userName}
                        className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-linear-to-br from-orange-500 to-amber-600 text-white font-black text-xs flex items-center justify-center uppercase shadow-2xs">
                        {(rev.userName || "U").charAt(0)}
                      </div>
                    )}
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white leading-tight">
                        {rev.userName} {rev.isOwn && "(You)"}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        Reviewed on: {timeAgo(rev.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-1 text-amber-500 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 rounded-lg border border-amber-200/60 dark:border-amber-800/40">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        size={11}
                        className={
                          star <= rev.rating
                            ? "fill-amber-400 text-amber-400"
                            : "text-slate-300 dark:text-slate-600"
                        }
                      />
                    ))}
                    <span className="text-[11px] font-black text-slate-700 dark:text-slate-300 ml-1">
                      {rev.rating}/5
                    </span>
                  </div>
                </div>

                {rev.reviewText && (
                  <p className="text-xs text-slate-700 dark:text-slate-300 font-medium leading-relaxed pl-1 whitespace-pre-line">
                    &ldquo;{rev.reviewText}&rdquo;
                  </p>
                )}
              </div>
            ))
          ) : (
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-200 dark:border-slate-800 text-center">
              <p className="text-xs text-slate-400">
                No reviews yet. Be the first to share your experience!
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Menu Card Full-Screen Preview Lightbox */}
      {menuPreviewOpen && spot.menuCardUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setMenuPreviewOpen(false)}
        >
          <div
            className="relative max-w-3xl w-full bg-slate-950 rounded-3xl overflow-hidden border border-slate-800 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
              <span className="text-xs font-bold text-white">
                {spot.name} — Menu Card
              </span>
              <button
                type="button"
                onClick={() => setMenuPreviewOpen(false)}
                className="p-1.5 rounded-full bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close menu card preview"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-3 max-h-[82vh] overflow-auto flex items-center justify-center">
              <img
                src={spot.menuCardUrl}
                alt={`${spot.name} menu card full view`}
                className="max-w-full max-h-[75vh] object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
