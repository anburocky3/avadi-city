"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChefHat,
  Star,
  MapPin,
  Search,
  Phone,
  IceCream,
  Clock,
  Moon,
  Plus,
  Heart,
  X,
  History,
  ShieldAlert,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

import useToast from "@/hooks/useToast";
import {
  Card,
  Badge,
  EmptyState,
} from "@/components/shared-components";
import { useTranslations } from "next-intl";
import { isShopOpenNow, getSearchMatchScore } from "@/lib/food-discovery";
import { getFoodDetailHref } from "@/lib/food-slugs";
import { formatCardLocality, formatCardStreetStub } from "@/utils/helper";
import { wards as allWardsData } from "@/data/wards";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useWard } from "@/features/ward";
import { useGuestPromptStore } from "@/store/useGuestPromptStore";
import { FilterFoodCategory, FoodSpot } from "../types";
import { IceCreamSymbol, NonVegSymbol, VegSymbol } from "./food-icons";

export interface FoodClientProps {
  initialSpots: FoodSpot[];
  hasError?: boolean;
}

const filterCategories: FilterFoodCategory[] = [
  {
    id: "All",
    name: "All Eateries",
    renderIcon: () => <span className="text-xs">🍽️</span>,
  },
  {
    id: "Late Night",
    name: "Late Night (Open Past 11 PM)",
    renderIcon: () => <span className="text-xs">🌙</span>,
  },
  {
    id: "Veg",
    name: "Pure Veg",
    renderIcon: () => <VegSymbol className="w-3.5 h-3.5" />,
  },
  {
    id: "Non-Veg",
    name: "Non-Veg",
    renderIcon: () => <NonVegSymbol className="w-3.5 h-3.5" />,
  },
  {
    id: "Ice Cream",
    name: "Ice Creams & Desserts",
    renderIcon: () => <IceCreamSymbol className="w-3.5 h-3.5" />,
  },
  {
    id: "Home Chefs",
    name: "Home Chefs & Bakers",
    renderIcon: () => <span className="text-xs">👩‍🍳</span>,
  },
];

export const FoodClient: React.FC<FoodClientProps> = ({
  initialSpots,
  hasError = false,
}) => {
  const { activeWard } = useWard();
  const { isAuthenticated } = useAuth();
  const openGuestPrompt = useGuestPromptStore((s) => s.openGuestPrompt);
  const router = useRouter();
  const t = useTranslations();
  const toast = useToast();

  // Primary Filter States
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [openNowOnly, setOpenNowOnly] = useState<boolean>(false);
  const [myWardOnly, setMyWardOnly] = useState<boolean>(false);
  const [myFavoritesOnly, setMyFavoritesOnly] = useState<boolean>(false);

  // Filter States
  const [favoritedShopIds, setFavoritedShopIds] = useState<Set<string>>(
    new Set(),
  );

  // Feature 6: Recently Viewed Shop IDs
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>([]);

  // 2. Fetch User Favorites
  const fetchFavorites = async () => {
    try {
      const res = await fetch("/api/foods/favorites", {
        credentials: "include",
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.favoritedShopIds)) {
          setFavoritedShopIds(new Set(json.favoritedShopIds.map(String)));
        }
      }
    } catch {
      // Non-blocking
    }
  };

  // 3. Fetch Recently Viewed
  const fetchRecentlyViewed = async () => {
    try {
      // Check localStorage first for instant display
      const local = localStorage.getItem("avadi_food_recently_viewed");
      if (local) {
        try {
          const parsed = JSON.parse(local);
          if (Array.isArray(parsed)) {
            setRecentlyViewedIds(parsed.map(String));
          }
        } catch {
          // ignore
        }
      }

      // Sync with server if authenticated
      if (isAuthenticated) {
        const res = await fetch("/api/foods/recently-viewed", {
          credentials: "include",
        });
        if (res.ok) {
          const json = await res.json();
          if (json.success && Array.isArray(json.recentShopIds)) {
            const serverIds = json.recentShopIds.map(String);
            setRecentlyViewedIds(serverIds);
            localStorage.setItem(
              "avadi_food_recently_viewed",
              JSON.stringify(serverIds),
            );
          }
        }
      }
    } catch {
      // Non-blocking
    }
  };

  useEffect(() => {
    fetchFavorites();
    fetchRecentlyViewed();
  }, [isAuthenticated]);

  const allSpots = initialSpots;

  // Record Recently Viewed
  const recordRecentlyViewed = useCallback(
    async (spot: FoodSpot) => {
      const stringId = String(spot.id);
      // Update local state and localStorage
      setRecentlyViewedIds((prev) => {
        const updated = [
          stringId,
          ...prev.filter((id) => id !== stringId),
        ].slice(0, 10);
        try {
          localStorage.setItem(
            "avadi_food_recently_viewed",
            JSON.stringify(updated),
          );
        } catch {
          // ignore
        }
        return updated;
      });

      // Sync to database if authenticated
      if (isAuthenticated) {
        try {
          await fetch("/api/foods/recently-viewed", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ shopId: stringId }),
          });
        } catch {
          // Non-blocking
        }
      }
    },
    [isAuthenticated],
  );

  // Toggle Favorite
  const handleToggleFavorite = async (e: React.MouseEvent, spot: FoodSpot) => {
    e.stopPropagation();

    if (!isAuthenticated) {
      openGuestPrompt("/food-and-dining");
      return;
    }

    const stringId = String(spot.id);
    const isCurrentlyFav = favoritedShopIds.has(stringId);

    // Optimistic UI update
    setFavoritedShopIds((prev) => {
      const next = new Set(prev);
      if (isCurrentlyFav) {
        next.delete(stringId);
      } else {
        next.add(stringId);
      }
      return next;
    });

    try {
      const res = await fetch("/api/foods/favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ shopId: stringId }),
      });
      const data = await res.json();
      if (data.success) {
        if (data.favorited) {
          toast.success("Saved to your favorites.");
        } else {
          toast.info("Removed from favorites.");
        }
      } else {
        // Rollback
        setFavoritedShopIds((prev) => {
          const next = new Set(prev);
          if (isCurrentlyFav) next.add(stringId);
          else next.delete(stringId);
          return next;
        });
        toast.error(
          data.message || "Unable to save this shop. Please try again.",
        );
      }
    } catch {
      // Rollback
      setFavoritedShopIds((prev) => {
        const next = new Set(prev);
        if (isCurrentlyFav) next.add(stringId);
        else next.delete(stringId);
        return next;
      });
      toast.error("Unable to save this shop. Please try again.");
    }
  };

  // Navigate to Dedicated Spot Detail Page
  const handleOpenSpotDetails = (spot: FoodSpot) => {
    void recordRecentlyViewed(spot);
    router.push(getFoodDetailHref(spot, allSpots));
  };

  // Helper to get realistic local area and street name for display
  const getSpotDisplayLocation = useCallback((spot: FoodSpot) => {
    if (spot.address && spot.address.trim()) {
      const cleaned = spot.address.replace(/^,\s*/, "").trim();
      if (
        cleaned &&
        !cleaned.toLowerCase().match(/^ward\s+\d+,\s*avadi$/i) &&
        !cleaned.toLowerCase().match(/^ward\s+\d+$/i)
      ) {
        return cleaned;
      }
    }

    const matchedWard = allWardsData.find((w) => w.id === spot.ward);
    if (matchedWard?.name) {
      return `${matchedWard.name}, Avadi`;
    }

    return `Ward ${spot.ward}, Avadi`;
  }, []);

  // Master Filter & Smart Search
  const filteredSpots = useMemo(() => {
    let list = [...allSpots];

    // 1. My Favorites Filter
    if (myFavoritesOnly) {
      list = list.filter((spot) => favoritedShopIds.has(String(spot.id)));
    }

    // 2. My Ward Filter
    if (myWardOnly) {
      list = list.filter((spot) => spot.ward === activeWard.id);
    }

    // 3. Open Now Filter
    if (openNowOnly) {
      list = list.filter((spot) => isShopOpenNow(spot));
    }

    // 4. Category Filter
    if (selectedCategory !== "All") {
      if (selectedCategory === "Late Night") {
        list = list.filter((spot) => spot.isLateNight === true);
      } else if (selectedCategory === "Veg") {
        list = list.filter(
          (spot) =>
            spot.foodType === "Veg" ||
            spot.isVeg === true ||
            spot.category === "Vegetarian",
        );
      } else if (selectedCategory === "Non-Veg") {
        list = list.filter(
          (spot) => spot.foodType === "Non-Veg" || spot.isVeg === false,
        );
      } else if (selectedCategory === "Ice Cream") {
        list = list.filter(
          (spot) =>
            spot.foodType === "Ice Cream" || spot.category === "Ice Cream",
        );
      } else if (selectedCategory === "Home Chefs") {
        list = list.filter(
          (spot) =>
            spot.category === "Home Chefs" || spot.category === "Bakeries",
        );
      } else {
        list = list.filter((spot) => spot.category === selectedCategory);
      }
    }

    // 5. Smart Search with Priority Scoring
    if (searchQuery.trim()) {
      const scored: Array<{ spot: FoodSpot; score: number }> = [];
      for (const spot of list) {
        const score = getSearchMatchScore(spot, searchQuery);
        if (score > 0) {
          scored.push({ spot, score });
        }
      }
      scored.sort((a, b) => b.score - a.score);
      return scored.map((item) => item.spot);
    }

    // 6. Default Sort: User's ward first
    return list.sort((a, b) => {
      const aMatches = a.ward === activeWard.id;
      const bMatches = b.ward === activeWard.id;
      if (aMatches && !bMatches) return -1;
      if (!aMatches && bMatches) return 1;
      return 0;
    });
  }, [
    allSpots,
    myFavoritesOnly,
    myWardOnly,
    openNowOnly,
    selectedCategory,
    searchQuery,
    favoritedShopIds,
    activeWard.id,
  ]);

  // Recently Viewed Spots
  const recentlyViewedSpots = useMemo(() => {
    if (recentlyViewedIds.length === 0) return [];
    const spotMap = new Map<string, FoodSpot>();
    for (const spot of allSpots) {
      spotMap.set(String(spot.id), spot);
    }
    const resolved: FoodSpot[] = [];
    for (const id of recentlyViewedIds) {
      const spot = spotMap.get(id);
      if (spot) resolved.push(spot);
    }
    return resolved;
  }, [recentlyViewedIds, allSpots]);

  // Nearby Ward Spots for initial strip
  const nearbySpots = useMemo(() => {
    return allSpots.filter((spot) => spot.ward === activeWard.id);
  }, [activeWard.id, allSpots]);

  const renderDietaryBadge = (spot: FoodSpot) => {
    if (spot.foodType === "Veg" || spot.isVeg === true) {
      return (
        <span className="px-2.5 py-1 rounded-xl text-[10px] font-black bg-emerald-50 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 flex items-center space-x-1.5 shrink-0 shadow-xs">
          <VegSymbol className="w-3.5 h-3.5" />
          <span className="tracking-wide">PURE VEG</span>
        </span>
      );
    }
    if (spot.foodType === "Non-Veg" || spot.isVeg === false) {
      return (
        <span className="px-2.5 py-1 rounded-xl text-[10px] font-black bg-rose-50 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-300 dark:border-rose-700 flex items-center space-x-1.5 shrink-0 shadow-xs">
          <NonVegSymbol className="w-3.5 h-3.5" />
          <span className="tracking-wide">NON-VEG</span>
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-xl text-[10px] font-black bg-purple-50 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300 border border-purple-300 dark:border-purple-700 flex items-center space-x-1.5 shrink-0 shadow-xs">
        <IceCreamSymbol className="w-3.5 h-3.5" />
        <span className="tracking-wide">ICE CREAM &amp; DESSERT</span>
      </span>
    );
  };

  const renderOpenStatusBadge = (spot: FoodSpot) => {
    const isOpen = isShopOpenNow(spot);
    if (isOpen) {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-500/90 text-white backdrop-blur-md flex items-center space-x-1 shadow-sm shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
          <span>Open Now</span>
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-900/80 text-slate-300 backdrop-blur-md flex items-center space-x-1 shadow-sm shrink-0">
        <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
        <span>Closed</span>
      </span>
    );
  };

  const renderRatingSummary = (spot: FoodSpot) => {
    const count = spot.reviewCount ?? 0;
    const rating = spot.rating;
    if (count > 0 && rating !== null && rating !== undefined) {
      return (
        <div className="flex items-center space-x-1 text-xs font-bold text-amber-500">
          <Star size={12} className="fill-amber-400 text-amber-400 shrink-0" />
          <span className="text-slate-900 dark:text-white font-extrabold">
            {rating}
          </span>
          <span className="text-slate-400 dark:text-slate-500 font-semibold text-[11px]">
            · {count} {count === 1 ? "review" : "reviews"}
          </span>
        </div>
      );
    }
    return (
      <span className="text-slate-400 dark:text-slate-500 text-[11px] font-medium">
        No reviews yet
      </span>
    );
  };

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto md:max-w-full space-y-5">
      {/* 1. Header & New Listing Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 dark:text-white leading-none">
            {t("foodTitle")}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 flex items-center font-medium">
            {/* <ChefHat size={14} className="text-primary mr-1" /> */}
            <span>{t("foodSubtitle")}</span>
          </p>
        </div>

        <button
          onClick={() => {
            if (!isAuthenticated) {
              openGuestPrompt("/food-and-dining/create");
              return;
            }
            router.push("/food-and-dining/create");
          }}
          className="self-start sm:self-auto px-4 py-2.5 rounded-2xl bg-primary hover:bg-primary/90 text-white font-black text-xs sm:text-sm shadow-sm hover:shadow transition flex items-center space-x-1.5 cursor-pointer active:scale-98"
        >
          <Plus size={16} />
          <span>New Listing</span>
        </button>
      </div>

      {/* 2. Slim Late Night Banner */}
      <div className="py-4 px-3.5 bg-linear-to-r from-indigo-950 via-slate-900 to-purple-950 text-white rounded-2xl shadow-md border border-indigo-700/50 relative overflow-hidden flex items-center justify-between">
        <div className="flex items-center space-x-2.5 min-w-0 relative z-10">
          <div className="p-1.5 rounded-lg bg-amber-400/20 text-amber-300 border border-amber-400/30 shrink-0">
            <Moon size={18} className="animate-pulse" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <h3 className="font-black text-sm text-white leading-tight flex items-center space-x-1.5">
              <span>Late Night Cravings in Avadi?</span>
              <span className="text-[10px] font-bold text-amber-300 bg-amber-400/10 px-1.5 rounded border border-amber-400/30">
                Past 11 PM
              </span>
            </h3>
            <p className="mt-1 text-[12px] text-indigo-200/80 font-medium truncate">
              24/7 Tea Stalls, 4:00 AM Biryani, &amp; Midnight Ice Creams
            </p>
          </div>
        </div>

        <button
          onClick={() => {
            setSelectedCategory("Late Night");
            setOpenNowOnly(false);
            setMyFavoritesOnly(false);
          }}
          className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black rounded-lg text-[10px] sm:text-xs shadow-sm transition shrink-0 cursor-pointer ml-2 relative z-10"
        >
          View Spots ➔
        </button>
      </div>

      {/* 3. FEATURE 1: Smart Search Bar */}
      <div className="relative">
        <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
          <Search size={18} />
        </span>
        <input
          type="text"
          value={searchQuery}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
            setSearchQuery(e.target.value)
          }
          placeholder="Search by dish, shop, cuisine, location (e.g. Biryani, Dosa, Paruthipattu)..."
          className="w-full pl-10 pr-10 py-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs sm:text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition shadow-xs"
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery("")}
            className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            title="Clear search"
          >
            <X size={16} />
          </button>
        )}
      </div>

      {/* 4. Quick Discovery Filter Chips (Open Now, My Ward, My Favorites) */}
      <div className="flex items-center space-x-2 overflow-x-auto -mx-4 px-4 pb-0.5 scrollbar-none">
        {/* Quick Filter: Open Now */}
        <button
          onClick={() => setOpenNowOnly((prev) => !prev)}
          className={`px-3 py-1.5 rounded-xl text-xs font-black whitespace-nowrap border transition duration-200 cursor-pointer flex items-center space-x-1.5 shrink-0 ${
            openNowOnly
              ? "bg-emerald-600 border-emerald-600 text-white shadow-sm"
              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-emerald-400"
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              openNowOnly ? "bg-white" : "bg-emerald-500"
            }`}
          />
          <span>Open Now</span>
        </button>

        {/* Quick Filter: My Ward */}
        <button
          onClick={() => setMyWardOnly((prev) => !prev)}
          className={`px-3 py-1.5 rounded-xl text-xs font-black whitespace-nowrap border transition duration-200 cursor-pointer flex items-center space-x-1.5 shrink-0 ${
            myWardOnly
              ? "bg-primary border-primary text-white shadow-sm"
              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-primary/50"
          }`}
        >
          <MapPin size={13} />
          <span>My Ward (Ward {activeWard.id})</span>
        </button>

        {/* Quick Filter: My Favorites */}
        <button
          onClick={() => {
            if (!isAuthenticated && !myFavoritesOnly) {
              toast.error("Please sign in to view your favorite food spots.");
              router.push("/login?redirect=/food-and-dining");
              return;
            }
            setMyFavoritesOnly((prev) => !prev);
          }}
          className={`px-3 py-1.5 rounded-xl text-xs font-black whitespace-nowrap border transition duration-200 cursor-pointer flex items-center space-x-1.5 shrink-0 ${
            myFavoritesOnly
              ? "bg-rose-600 border-rose-600 text-white shadow-sm"
              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-rose-400"
          }`}
        >
          <Heart
            size={13}
            className={
              myFavoritesOnly ? "fill-white text-white" : "text-rose-500"
            }
          />
          <span>My Favorites</span>
          {favoritedShopIds.size > 0 && (
            <span
              className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                myFavoritesOnly
                  ? "bg-white/20 text-white"
                  : "bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400"
              }`}
            >
              {favoritedShopIds.size}
            </span>
          )}
        </button>
      </div>

      {/* 5. Category Chips */}
      <div className="overflow-x-auto -mx-4 px-4 pb-1 scrollbar-none flex space-x-2">
        {filterCategories.map((cat) => {
          const isSelected = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3.5 py-2 rounded-2xl text-xs font-black whitespace-nowrap border transition duration-200 cursor-pointer flex items-center space-x-1.5 ${
                isSelected
                  ? "bg-primary border-primary text-white shadow-md scale-[1.02]"
                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              {cat.renderIcon()}
              <span>{cat.name}</span>
            </button>
          );
        })}
      </div>

      {/* 6. FEATURE 6: Recently Viewed Horizontal Strip */}
      {recentlyViewedSpots.length > 0 &&
        !searchQuery &&
        selectedCategory === "All" &&
        !myFavoritesOnly &&
        !myWardOnly && (
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between">
              <h2 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center space-x-1.5">
                <History size={15} className="text-primary" />
                <span>Recently Viewed</span>
              </h2>
              <span className="text-[10px] font-semibold text-slate-400">
                {recentlyViewedSpots.length} saved
              </span>
            </div>

            <div className="overflow-x-auto -mx-4 px-4 pb-2 flex space-x-3 scrollbar-none">
              {recentlyViewedSpots.map((spot) => (
                <div
                  key={`recent-${spot.id}`}
                  onClick={() => handleOpenSpotDetails(spot)}
                  className="w-56 shrink-0 rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-primary/50 transition cursor-pointer p-0 shadow-xs flex flex-col justify-between"
                >
                  <div className="h-24 overflow-hidden relative">
                    <img
                      src={spot.imageUrl}
                      alt={spot.name}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-2 left-2">
                      {renderOpenStatusBadge(spot)}
                    </div>
                    <button
                      onClick={(e) => handleToggleFavorite(e, spot)}
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center text-white hover:scale-110 active:scale-90 transition"
                      aria-label="Save to favorites"
                    >
                      <Heart
                        size={13}
                        className={
                          favoritedShopIds.has(String(spot.id))
                            ? "fill-rose-500 text-rose-500"
                            : "text-white"
                        }
                      />
                    </button>
                  </div>

                  <div className="p-3 space-y-1">
                    <h4 className="font-extrabold text-xs text-slate-900 dark:text-white line-clamp-1">
                      {spot.name}
                    </h4>
                    <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 line-clamp-1">
                      {spot.specialty}
                    </p>
                    <div className="pt-1 flex items-center justify-between gap-2">
                      {renderRatingSummary(spot)}
                      <span
                        title={spot.address}
                        className="inline-flex items-center gap-1 text-[9px] font-bold text-slate-400 min-w-0 max-w-[55%]"
                      >
                        <MapPin size={10} className="shrink-0 text-rose-500" />
                        <span className="truncate">
                          {formatCardLocality(spot.address)}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      {/* 7. Nearby / Ward-Specific Horizontal Strip */}
      {nearbySpots.length > 0 &&
        selectedCategory === "All" &&
        !searchQuery &&
        !myWardOnly &&
        !myFavoritesOnly && (
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <h2 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center">
                <MapPin size={15} className="text-primary mr-1" />
                <span>Right Near You (Ward {activeWard.id})</span>
              </h2>
            </div>

            <div className="overflow-x-auto -mx-4 px-4 pb-3 flex space-x-4 scrollbar-none">
              {nearbySpots.map((spot) => (
                <Card
                  key={spot.id}
                  onClick={() => handleOpenSpotDetails(spot)}
                  className="w-64 shrink-0 flex flex-col justify-between overflow-hidden bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 hover:border-primary/50 transition cursor-pointer p-0"
                >
                  <div className="h-28 overflow-hidden relative">
                    <img
                      src={spot.imageUrl}
                      alt={spot.name}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-2 left-2">
                      {renderOpenStatusBadge(spot)}
                    </div>
                    <div className="absolute top-2 right-2 flex items-center space-x-1">
                      <button
                        onClick={(e) => handleToggleFavorite(e, spot)}
                        className="w-7 h-7 rounded-full bg-black/60 backdrop-blur-md flex items-center justify-center text-white hover:scale-110 active:scale-90 transition"
                        aria-label="Save to favorites"
                      >
                        <Heart
                          size={13}
                          className={
                            favoritedShopIds.has(String(spot.id))
                              ? "fill-rose-500 text-rose-500"
                              : "text-white"
                          }
                        />
                      </button>
                    </div>
                    <div className="absolute bottom-2 left-2">
                      {renderDietaryBadge(spot)}
                    </div>
                  </div>

                  <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                    <div className="space-y-1">
                      <h3 className="font-extrabold text-xs text-slate-900 dark:text-white line-clamp-1">
                        {spot.name}
                      </h3>
                      <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 line-clamp-1">
                        {spot.specialty}
                      </p>
                      <div className="pt-0.5">{renderRatingSummary(spot)}</div>
                    </div>

                    <div className="flex items-center justify-between mt-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                      <Badge
                        variant="primary"
                        className="text-[9px] w-fit max-w-[140px] font-black inline-flex items-center gap-1"
                      >
                        <MapPin size={9} className="shrink-0" />
                        <span className="truncate" title={spot.address}>
                          {formatCardLocality(spot.address)}
                        </span>
                      </Badge>

                      {spot.isLateNight && (
                        <span className="text-[9px] font-black text-amber-600 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 px-1.5 py-0.5 rounded-full flex items-center">
                          <Moon size={9} className="mr-0.5" />
                          <span>Late Night</span>
                        </span>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}

      {/* 8. Main Food Catalog */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
            {myFavoritesOnly
              ? "My Favorite Food Spots"
              : myWardOnly
                ? `Eateries in Ward ${activeWard.id}`
                : selectedCategory === "All"
                  ? "All Eateries in Avadi"
                  : `${selectedCategory} Catalog`}
          </h2>

          {(openNowOnly || myWardOnly || myFavoritesOnly || searchQuery) && (
            <button
              onClick={() => {
                setOpenNowOnly(false);
                setMyWardOnly(false);
                setMyFavoritesOnly(false);
                setSearchQuery("");
                setSelectedCategory("All");
              }}
              className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>

        <AnimatePresence>
          {hasError ? (
            <motion.div
              key="error"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <EmptyState
                icon={ShieldAlert}
                title="Unable to Load Food & Dining Listings"
                description="There was a temporary problem loading food listings from the database. Please refresh or try again later."
                actionText="Refresh Page"
                onAction={() => window.location.reload()}
              />
            </motion.div>
          ) : initialSpots.length === 0 ? (
            <motion.div
              key="empty-db"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <EmptyState
                icon={ChefHat}
                title="No Food & Dining Listings Yet"
                description="Approved restaurants, cafes, and local eateries from the community will appear here once added."
                actionText="Add a Food Spot"
                onAction={() => {
            if (!isAuthenticated) {
              openGuestPrompt("/food-and-dining/create");
              return;
            }
            router.push("/food-and-dining/create");
          }}
              />
            </motion.div>
          ) : filteredSpots.length > 0 ? (
            <motion.div
              key="vertical-grid"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 max-w-2xl md:max-w-full mx-auto"
            >
              {filteredSpots.map((spot) => {
                const isFavorited = favoritedShopIds.has(String(spot.id));
                return (
                  <Card
                    key={spot.id}
                    onClick={() => handleOpenSpotDetails(spot)}
                    className={`rounded-3xl sm:rounded-[28px] overflow-hidden bg-white dark:bg-slate-900 border transition cursor-pointer p-0 flex flex-col justify-between group shadow-xs hover:shadow-md ${
                      spot.ward === activeWard.id
                        ? "border-orange-500/50 ring-2 ring-orange-500/10"
                        : "border-slate-200/90 dark:border-slate-800 hover:border-orange-400/40"
                    }`}
                  >
                    {/* Top Image Banner */}
                    <div className="h-48 sm:h-56 w-full relative bg-slate-100 dark:bg-slate-800 overflow-hidden rounded-t-3xl sm:rounded-t-[28px]">
                      <img
                        src={spot.imageUrl}
                        alt={spot.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover rounded-t-3xl sm:rounded-t-[28px] group-hover:scale-105 transition-transform duration-300"
                      />

                      {/* Top-Left: Open Now Badge */}
                      <div className="absolute top-3 left-3 flex items-center space-x-1.5">
                        {renderOpenStatusBadge(spot)}
                        {spot.isLateNight && (
                          <div className="bg-indigo-950/85 backdrop-blur-md border border-indigo-500/40 text-indigo-200 px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center shadow-md">
                            <Moon size={11} className="text-amber-300 mr-1" />
                            <span>Late-Night</span>
                          </div>
                        )}
                      </div>

                      {/* Top-Right: Favorite Button & Review Rating */}
                      <div className="absolute top-3 right-3 flex items-center space-x-2">
                        {/* FEATURE 5: Favorite Action Button */}
                        <button
                          type="button"
                          onClick={(e) => handleToggleFavorite(e, spot)}
                          className="w-8 h-8 rounded-full bg-white/90 dark:bg-slate-900/90 backdrop-blur-md flex items-center justify-center transition shadow-md hover:scale-110 active:scale-90"
                          title={
                            isFavorited
                              ? "Saved to Favorites"
                              : "Save to Favorites"
                          }
                          aria-label="Save to favorites"
                        >
                          <Heart
                            size={16}
                            className={`transition-colors ${
                              isFavorited
                                ? "fill-rose-500 text-rose-500"
                                : "text-slate-600 dark:text-slate-300 hover:text-rose-500"
                            }`}
                          />
                        </button>
                      </div>

                      {/* Bottom-Left: Dietary Symbol */}
                      <div className="absolute bottom-3 left-3">
                        {renderDietaryBadge(spot)}
                      </div>
                    </div>

                    {/* Card Content Area */}
                    <div className="p-4 sm:p-5 space-y-2.5 flex-1 flex flex-col justify-between">
                      <div className="space-y-1.5">
                        {/* Subheading row: Food Type & Ward */}
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[11px] font-black uppercase tracking-wider text-orange-600 dark:text-orange-400">
                            {spot.isLateNight
                              ? "LATE-NIGHT FOOD SPOT"
                              : spot.foodType
                                ? `${spot.foodType.toUpperCase()} EATERIES`
                                : "LOCAL FOOD SPOT"}
                          </span>
                          <span
                            title={spot.address}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 dark:text-slate-500 max-w-[55%]"
                          >
                            <MapPin size={11} className="shrink-0 text-rose-500" />
                            <span className="truncate">
                              {formatCardLocality(spot.address)}
                            </span>
                          </span>
                        </div>

                        {/* Shop Name */}
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug line-clamp-1">
                            {spot.name}
                          </h3>
                        </div>

                        {/* FEATURE 2: Rating & Reviews Summary */}
                        <div className="pt-0.5 flex items-center justify-between">
                          {renderRatingSummary(spot)}
                          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 line-clamp-1">
                            {spot.specialty}
                          </span>
                        </div>

                        {/* Timing */}
                        <p className="text-xs font-medium text-slate-600 dark:text-slate-400 flex items-center pt-0.5">
                          <Clock
                            size={13}
                            className="text-amber-500 mr-1.5 shrink-0"
                          />
                          <span>{spot.timing || "Open Today"}</span>
                        </p>

                        {/* CUISINES DISPLAY (Requirement 4) */}
                        {spot.cuisines && (
                          <div className="pt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 overflow-hidden">
                            <span className="font-bold text-slate-700 dark:text-slate-300 shrink-0">
                              Cuisines:
                            </span>
                            <span className="truncate text-orange-600 dark:text-orange-400 font-semibold">
                              {spot.cuisines
                                .split(",")
                                .map((c) => c.trim())
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </div>
                        )}

                        {/* Popular Items preview if present */}
                        {spot.popularItems && spot.popularItems.length > 0 && (
                          <div className="pt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 overflow-hidden">
                            <span className="font-bold text-slate-700 dark:text-slate-300 shrink-0">
                              Popular:
                            </span>
                            <span className="truncate">
                              {spot.popularItems.slice(0, 3).join(" · ")}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Footer: Street Stub & Action */}
                      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                        <p
                          title={getSpotDisplayLocation(spot)}
                          className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-start gap-1.5 leading-snug"
                        >
                          <MapPin
                            size={13}
                            className="mt-0.5 text-rose-500 shrink-0"
                          />
                          <span className="line-clamp-1">
                            {formatCardStreetStub(getSpotDisplayLocation(spot))}
                          </span>
                        </p>

                        <div className="flex items-center justify-end space-x-2">
                          <Link
                            href={getFoodDetailHref(spot, allSpots)}
                            onClick={(e) => {
                              e.stopPropagation();
                              void recordRecentlyViewed(spot);
                            }}
                            className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs rounded-full transition cursor-pointer"
                          >
                            View Details
                          </Link>

                          <button
                            onClick={(e: React.MouseEvent) => {
                              e.stopPropagation();
                              if (spot.phone) {
                                window.location.href = `tel:${spot.phone}`;
                              } else {
                                toast.info(
                                  "Phone number not provided for this eatery.",
                                );
                              }
                            }}
                            className="px-3.5 py-1.5 bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs rounded-full shadow-xs transition flex items-center space-x-1.5 cursor-pointer hover:scale-105 active:scale-95"
                          >
                            <Phone size={12} />
                            <span>Call</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </motion.div>
          ) : (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              {searchQuery ? (
                <EmptyState
                  icon={Search}
                  title={`No food listings found for '${searchQuery}'`}
                  description="Try checking for spelling or searching for a different dish or area."
                  actionText="Clear Search"
                  onAction={() => setSearchQuery("")}
                />
              ) : myFavoritesOnly ? (
                <EmptyState
                  icon={Heart}
                  title="No saved food spots yet"
                  description="Click the heart icon on any food shop to save it to your favorites."
                  actionText="Show All Eateries"
                  onAction={() => setMyFavoritesOnly(false)}
                />
              ) : myWardOnly ? (
                <EmptyState
                  icon={MapPin}
                  title={`No food listings found in your ward (Ward ${activeWard.id})`}
                  description="No listings found matching your current filter in this ward."
                  actionText="View All Food Listings"
                  onAction={() => setMyWardOnly(false)}
                />
              ) : openNowOnly ? (
                <EmptyState
                  icon={Clock}
                  title="No eateries currently open"
                  description="Matching eateries are currently closed right now. Check back during opening hours."
                  actionText="Show All Eateries"
                  onAction={() => setOpenNowOnly(false)}
                />
              ) : (
                <EmptyState
                  icon={ChefHat}
                  title={`No ${selectedCategory} spots found`}
                  description="Try clearing search keywords or switching category filters."
                  actionText="Show All Eateries"
                  onAction={() => {
                    setSelectedCategory("All");
                    setSearchQuery("");
                  }}
                />
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
