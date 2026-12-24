"use client";

import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useQuery } from "@tanstack/react-query";
import {
  HeartPulse,
  Activity,
  ShieldAlert,
  Search,
  MapPin,
  Clock,
  Phone,
  Star,
  Navigation,
  Pill,
  Stethoscope,
  Building2,
  HelpCircle,
  PawPrint,
  LucideIcon,
  X,
  Plus,
  Crosshair,
  Loader2,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

import {
  Card,
  Badge,
  Modal,
  EmptyState,
  SkeletonLoader,
} from "@/components/shared-components";
import {
  checkFacilityOpenStatus,
  formatDistance,
  getDirectionsUrl,
  hasValidCoordinates,
  matchesHealthcareCategory,
  matchesHealthcareSearch,
  selectNearestEmergencyByCategory,
  sortFacilitiesByDistance,
  FacilityOpenStatus,
} from "@/lib/healthcare-discovery";
import { authService } from "@/features/auth/services/auth.service";
import { useGuestPromptStore } from "@/store/useGuestPromptStore";
import {
  ALL_AVADI_STREETS,
  AVADI_WARD_COORDINATES,
  getAvadiStreetCoordinates,
  StreetItem,
} from "@/lib/wards";
import { WARD_MAP, wards } from "@/data/wards";
import { formatCardLocality, formatCardStreetStub } from "@/utils/helper";
import type { HealthcareFacility } from "@/features/healthcare/types";

export interface FilterCategory {
  id: string;
  nameKey: string;
  icon: LucideIcon;
  badgeBg?: string;
}

export interface HealthcareClientProps {
  initialFacilities: HealthcareFacility[];
  hasError?: boolean;
}

// Category filter configuration
const CATEGORIES: FilterCategory[] = [
  { id: "All", nameKey: "allSpots", icon: Activity },
  { id: "24x7 Emergency", nameKey: "emergency24x7", icon: ShieldAlert },
  { id: "Hospitals", nameKey: "hospitals", icon: HeartPulse },
  { id: "Pharmacies", nameKey: "pharmacies", icon: Pill },
  { id: "Clinics", nameKey: "clinics", icon: Stethoscope },
  { id: "Diagnostics", nameKey: "diagnostics", icon: Building2 },
  { id: "Pet Hospitals", nameKey: "petHospitals", icon: PawPrint },
  { id: "Pet Clinics", nameKey: "petClinics", icon: PawPrint },
];

/**
 * Reusable Public Facility Card
 * Used consistently across both the main directory and emergency facilities.
 */
interface PublicFacilityCardProps {
  facility: HealthcareFacility;
  onClick: () => void;
  openStatus: FacilityOpenStatus;
  distStr: string | null;
  directionsUrl: string;
  t: (key: any) => string;
}

const PublicFacilityCard: React.FC<PublicFacilityCardProps> = ({
  facility,
  onClick,
  openStatus,
  distStr,
  directionsUrl,
  t,
}) => {
  return (
    <Card
      onClick={onClick}
      className={`rounded-3xl overflow-hidden bg-white dark:bg-slate-900 border transition cursor-pointer p-0 flex flex-col justify-between group shadow-sm hover:shadow-md ${
        facility.is24x7 || facility.hasEmergencyUnit
          ? "border-rose-300 dark:border-rose-800/80 ring-2 ring-rose-500/10"
          : "border-slate-200/90 dark:border-slate-800 hover:border-rose-400/40"
      }`}
    >
      {/* Image Holder */}
      <div className="h-44 sm:h-52 w-full relative bg-slate-100 dark:bg-slate-800 overflow-hidden rounded-t-3xl">
        <img
          src={facility.imageUrl}
          alt={facility.name}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />

        {/* Top Badges (No Verified Badge) */}
        <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap max-w-[75%]">
          {facility.is24x7 && (
            <span className="bg-rose-600 text-white text-[10px] font-black uppercase px-2.5 py-1 rounded-lg shadow-md flex items-center gap-1 shrink-0">
              <ShieldAlert size={12} />
              24/7 Emergency
            </span>
          )}
          <span
            title={facility.address}
            className="inline-flex items-center gap-1 bg-slate-900/80 backdrop-blur-md text-white font-extrabold text-[10px] px-2.5 py-1 rounded-lg shadow-md max-w-full"
          >
            <MapPin size={10} className="shrink-0 text-rose-400" />
            <span className="truncate">
              {formatCardLocality(facility.address)}
            </span>
          </span>
        </div>

        {facility.rating ? (
          <div className="absolute top-3 right-3 bg-amber-500 text-slate-950 px-2.5 py-1 rounded-lg text-xs font-black flex items-center shadow-md">
            <Star size={12} className="fill-slate-950 text-slate-950 mr-1" />
            <span>{facility.rating}</span>
          </div>
        ) : null}
      </div>

      {/* Body Info */}
      <div className="p-4 sm:p-5 space-y-2.5 flex-1 flex flex-col justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 truncate">
              {facility.category}
            </span>

            {/* Dynamic Open Now Status Badge */}
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-wide border shadow-2xs shrink-0 ${
                openStatus.isOpen
                  ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  openStatus.isOpen
                    ? "bg-emerald-500 animate-pulse"
                    : "bg-slate-400"
                }`}
              />
              <span>{openStatus.label}</span>
            </span>
          </div>

          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug line-clamp-1">
            {facility.name}
          </h3>

          {facility.specialty && (
            <p className="text-xs sm:text-sm font-semibold text-emerald-600 dark:text-emerald-400 line-clamp-1">
              {facility.specialty}
            </p>
          )}

          {facility.services && facility.services.length > 0 && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium line-clamp-1">
              <span className="font-bold text-slate-700 dark:text-slate-300">
                Services:{" "}
              </span>
              {facility.services.slice(0, 4).join(" · ")}
            </p>
          )}

          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
            {facility.description}
          </p>

          {/* Feature Badges */}
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            {facility.hasEmergencyUnit && (
              <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-extrabold border border-rose-200 dark:border-rose-900">
                Emergency Care
              </span>
            )}
            {facility.hasPharmacy && (
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold border border-emerald-200 dark:border-emerald-900">
                Pharmacy
              </span>
            )}
            {facility.ambulancePhone && (
              <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 text-[10px] font-extrabold border border-amber-200 dark:border-amber-900">
                Ambulance
              </span>
            )}
            {facility.hasHomeDelivery && (
              <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[10px] font-extrabold border border-blue-200 dark:border-blue-900">
                Home Delivery
              </span>
            )}
            {facility.appointments &&
              facility.appointments !== "Not Available" && (
                <span className="px-2 py-0.5 rounded-md bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 text-[10px] font-extrabold border border-violet-200 dark:border-violet-900">
                  {facility.appointments}
                </span>
              )}
            {facility.consultationFee !== undefined &&
              facility.consultationFee !== null && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold border border-emerald-200 dark:border-emerald-900">
                  {facility.consultationFee === 0
                    ? "Fee: Free"
                    : `Consultation Fee: ₹${facility.consultationFee}`}
                </span>
              )}
          </div>

          {/* Time, Phone & Distance Row */}
          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 pt-1 flex-wrap">
            <span className="flex items-center gap-1 font-medium">
              <Clock size={12} className="text-slate-400 shrink-0" />
              <span>{openStatus.displayTimings}</span>
            </span>

            {facility.phone && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <Phone size={11} className="text-emerald-500 shrink-0" />
                <span>{facility.phone}</span>
              </span>
            )}

            {distStr && (
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/80 px-2 py-0.5 rounded-md border border-slate-200/80 dark:border-slate-700">
                <MapPin size={11} className="text-rose-500 shrink-0" />
                <span>{distStr}</span>
              </span>
            )}
          </div>
        </div>

        {/* Street Stub & Action Footer */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
          <p
            title={facility.address}
            className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-start gap-1.5 leading-snug"
          >
            <MapPin size={13} className="text-rose-500 shrink-0 mt-0.5" />
            <span className="line-clamp-2">
              {formatCardStreetStub(facility.address)}
            </span>
          </p>

          <div className="flex items-center justify-end gap-2">
            {/* Green Call Button */}
            {facility.phone && (
              <a
                href={`tel:${facility.phone}`}
                onClick={(e) => e.stopPropagation()}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center space-x-1 cursor-pointer active:scale-98"
              >
                <Phone size={12} />
                <span>{t("call")}</span>
              </a>
            )}

            {/* Directions Button */}
            <a
              href={directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-xl border border-slate-200 dark:border-slate-700 transition flex items-center space-x-1 cursor-pointer active:scale-98"
            >
              <Navigation size={12} />
              <span>{t("maps")}</span>
            </a>
          </div>
        </div>
      </div>
    </Card>
  );
};

type LocationStatus =
  | "loading"
  | "granted"
  | "saved"
  | "denied"
  | "unavailable"
  | "manual";

type HealthcareFacilityWithDistance = HealthcareFacility & {
  distanceKm: number | null;
};

export const HealthcareClient: React.FC<HealthcareClientProps> = ({
  initialFacilities,
  hasError = false,
}) => {
  const router = useRouter();
  const t = useTranslations("healthcare");
  const openGuestPrompt = useGuestPromptStore((s) => s.openGuestPrompt);

  const { data: authUser } = useQuery({
    queryKey: ["authUser"],
    queryFn: authService.getMe,
    staleTime: 5 * 60 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [openNowOnly, setOpenNowOnly] = useState<boolean>(false);
  const [selectedFacility, setSelectedFacility] =
    useState<HealthcareFacilityWithDistance | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // User location state (no hardcoded fallback coordinates)
  const [locationStatus, setLocationStatus] =
    useState<LocationStatus>("loading");
  const [userCoords, setUserCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [locationLabel, setLocationLabel] = useState<string>("");
  const [locationMessage, setLocationMessage] = useState<string>("");
  const [showManualSelector, setShowManualSelector] = useState<boolean>(false);
  const [manualStreetQuery, setManualStreetQuery] = useState<string>("");
  const [selectedManualWardId, setSelectedManualWardId] = useState<string>("");
  const locationRequestIdRef = useRef<number>(0);

  const applySavedOrPromptFallback = useCallback(
    (fallbackStatus: "denied" | "unavailable", message: string) => {
      if (
        authUser &&
        hasValidCoordinates(authUser.latitude, authUser.longitude)
      ) {
        const savedLabel = formatCardLocality(
          authUser.address,
          authUser.streetName,
        );
        setUserCoords({
          lat: authUser.latitude as number,
          lng: authUser.longitude as number,
        });
        setLocationStatus("saved");
        setLocationLabel(savedLabel);
        setLocationMessage(
          `GPS location ${fallbackStatus === "denied" ? "permission denied" : "unavailable"}. Showing distances from your saved residential location (${savedLabel}).`,
        );
        setShowManualSelector(false);
        return;
      }

      setUserCoords(null);
      setLocationLabel("");
      setLocationStatus(fallbackStatus);
      setLocationMessage(message);
      setShowManualSelector(true);
    },
    [authUser],
  );

  const detectCurrentLocation = useCallback(
    async (forcePrompt = false) => {
      const requestId = ++locationRequestIdRef.current;

      if (typeof window === "undefined" || !("geolocation" in navigator)) {
        Promise.resolve().then(() => {
          if (requestId !== locationRequestIdRef.current) return;
          applySavedOrPromptFallback(
            "unavailable",
            "Geolocation is not supported by your browser. Select your Avadi street or ward below to calculate distances.",
          );
        });
        return;
      }

      // Avoid repeated permission checks when permission was already denied on initial load
      if (!forcePrompt && navigator.permissions?.query) {
        try {
          const permStatus = await navigator.permissions.query({
            name: "geolocation",
          });
          if (requestId !== locationRequestIdRef.current) return;
          if (permStatus.state === "denied") {
            applySavedOrPromptFallback(
              "denied",
              "Location permission was denied. Select your Avadi street or ward below to find nearby facilities.",
            );
            return;
          }
        } catch {
          // Permissions API unavailable; fall through to standard getCurrentPosition
        }
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (requestId !== locationRequestIdRef.current) return;
          setUserCoords({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
          setLocationStatus("granted");
          setLocationLabel("Your current location");
          setLocationMessage("");
          setShowManualSelector(false);
        },
        (error) => {
          if (requestId !== locationRequestIdRef.current) return;
          if (error.code === error.PERMISSION_DENIED) {
            applySavedOrPromptFallback(
              "denied",
              "Location permission was denied. Select your Avadi street or ward below to find nearby facilities.",
            );
          } else {
            applySavedOrPromptFallback(
              "unavailable",
              "Unable to detect your current location automatically. Select your Avadi street or ward below or try refreshing.",
            );
          }
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
      );
    },
    [applySavedOrPromptFallback],
  );

  const handleRefreshLocation = useCallback(() => {
    setLocationStatus("loading");
    setLocationMessage("");
    void detectCurrentLocation(true);
  }, [detectCurrentLocation]);

  useEffect(() => {
    void detectCurrentLocation(false);
    // Intentionally run once on mount so repeated permission requests are not triggered.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // If GPS failed before authUser loaded and saved coordinates exist, automatically apply them.
  useEffect(() => {
    if (
      (locationStatus === "denied" || locationStatus === "unavailable") &&
      !userCoords &&
      authUser &&
      hasValidCoordinates(authUser.latitude, authUser.longitude)
    ) {
      applySavedOrPromptFallback(
        locationStatus,
        "Showing distances from your saved residential location.",
      );
    }
  }, [locationStatus, userCoords, authUser, applySavedOrPromptFallback]);

  const manualStreetResults = useMemo(() => {
    const q = manualStreetQuery.trim().toLowerCase();
    if (!q) return [];
    return ALL_AVADI_STREETS.filter((item) =>
      item.streetName.toLowerCase().includes(q),
    ).slice(0, 12);
  }, [manualStreetQuery]);

  const handleSelectManualStreet = useCallback((street: StreetItem) => {
    locationRequestIdRef.current += 1;
    const coords = getAvadiStreetCoordinates(street);
    setUserCoords(coords);
    setLocationStatus("manual");
    setLocationLabel(`${street.streetName} (Ward ${street.wardNo})`);
    setLocationMessage("");
    setManualStreetQuery(street.streetName);
    setSelectedManualWardId(String(street.wardNo));
    setShowManualSelector(false);
  }, []);

  const handleSelectManualWard = useCallback((wardIdStr: string) => {
    if (!wardIdStr) return;
    const wardId = Number(wardIdStr);
    const coords = AVADI_WARD_COORDINATES[wardId];
    if (!coords) return;

    locationRequestIdRef.current += 1;
    const wardInfo = wards.find((w) => w.id === wardId);
    setUserCoords(coords);
    setLocationStatus("manual");
    setLocationLabel(
      wardInfo ? `Ward ${wardId} – ${wardInfo.name}` : `Ward ${wardId}`,
    );
    setLocationMessage("");
    setSelectedManualWardId(wardIdStr);
    setManualStreetQuery("");
    setShowManualSelector(false);
  }, []);

  // Open details modal
  const handleOpenFacilityDetail = useCallback(
    (facility: HealthcareFacilityWithDistance) => {
      setSelectedFacility(facility);
    },
    [],
  );

  // Smooth category transition without resetting location
  const handleSelectCategory = useCallback((categoryId: string) => {
    setSelectedCategory(categoryId);
    setIsLoading(true);
    setTimeout(() => {
      setIsLoading(false);
    }, 180);
  }, []);

  // Emergency Facilities: 1 nearest facility per category (Hospital, Pharmacy, Clinic, Pet Hospital)
  const emergencyCategorySlots = useMemo(
    () => selectNearestEmergencyByCategory(initialFacilities, userCoords),
    [initialFacilities, userCoords],
  );

  // Filter and sort healthcare facilities strictly by nearest distance when userCoords is available
  const filteredFacilities = useMemo<HealthcareFacilityWithDistance[]>(() => {
    let list = [...initialFacilities];

    if (selectedCategory !== "All") {
      list = list.filter((f) =>
        matchesHealthcareCategory(f, selectedCategory),
      );
    }

    // Open Now filter
    if (openNowOnly) {
      list = list.filter((f) => checkFacilityOpenStatus(f).isOpen);
    }

    // Search query filter (matches name, location, address, ward, specialty, services)
    if (searchQuery.trim()) {
      list = list.filter((f) =>
        matchesHealthcareSearch(f, searchQuery, WARD_MAP[f.ward]),
      );
    }

    return sortFacilitiesByDistance(list, userCoords);
  }, [
    selectedCategory,
    searchQuery,
    openNowOnly,
    initialFacilities,
    userCoords,
  ]);

  const { facilitiesWithCoords, facilitiesWithoutCoords } = useMemo(() => {
    if (!userCoords) {
      return {
        facilitiesWithCoords: filteredFacilities,
        facilitiesWithoutCoords: [] as HealthcareFacilityWithDistance[],
      };
    }

    const withCoords: HealthcareFacilityWithDistance[] = [];
    const withoutCoords: HealthcareFacilityWithDistance[] = [];
    for (const facility of filteredFacilities) {
      if (
        facility.distanceKm !== null &&
        hasValidCoordinates(facility.latitude, facility.longitude)
      ) {
        withCoords.push(facility);
      } else {
        withoutCoords.push(facility);
      }
    }
    return {
      facilitiesWithCoords: withCoords,
      facilitiesWithoutCoords: withoutCoords,
    };
  }, [filteredFacilities, userCoords]);

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto md:max-w-full space-y-6 pb-28 sm:pb-32">
      {/* Title Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 dark:text-white leading-none">
            {t("title")}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 flex items-center font-medium">
            <HeartPulse
              size={14}
              className="text-rose-500 mr-1 animate-pulse"
            />
            <span>{t("subtitle")}</span>
          </p>
        </div>

        {/* New Facilities Action - Orange Theme Style */}
        <Link
          href="/healthcare/create"
          onClick={(e) => {
            if (!authUser) {
              e.preventDefault();
              openGuestPrompt("/healthcare/create");
            }
          }}
          className="px-3.5 py-2 sm:px-4 sm:py-2.5 bg-primary hover:bg-orange-600 text-white font-extrabold rounded-2xl text-xs sm:text-sm shadow-md transition flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-98"
        >
          <Plus size={16} />
          <span>New Facilities</span>
        </Link>
      </div>

      {/* ============================================================ */}
      {/* 1. SEARCH BAR & 2. HORIZONTAL SCROLLABLE FILTER CHIPS        */}
      {/* ============================================================ */}
      <div className="space-y-3">
        {/* Full-width rounded search bar */}
        <div className="relative w-full">
          <span className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 dark:text-slate-400">
            <Search size={18} />
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              setSearchQuery(e.target.value)
            }
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchPlaceholder")}
            className="w-full pl-11 pr-10 py-3.5 rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0d1526] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-transparent transition shadow-sm"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Clear search"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {/* Horizontal scrollable filter bar (9 chips in exact order) */}
        <div className="overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 flex items-center gap-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {/* 1. Open Now */}
          <button
            type="button"
            onClick={() => setOpenNowOnly((prev) => !prev)}
            aria-pressed={openNowOnly}
            className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap border transition duration-200 cursor-pointer flex items-center gap-2 shrink-0 ${
              openNowOnly
                ? "bg-emerald-600 border-emerald-500 text-white shadow-md shadow-emerald-950/25"
                : "bg-white dark:bg-[#111928] border-slate-200 dark:border-slate-800/90 text-slate-700 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/80"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                openNowOnly ? "bg-white" : "bg-emerald-500"
              }`}
            />
            <span>Open Now</span>
          </button>

          {/* 2-9. Category Chips */}
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isSelected = selectedCategory === cat.id;
            const label = t(`categories.${cat.nameKey}`);

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleSelectCategory(cat.id)}
                aria-pressed={isSelected}
                className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap border transition duration-200 cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  isSelected
                    ? "bg-[#f4004d] dark:bg-[#f4004d] border-[#f4004d] text-white shadow-md shadow-rose-950/30"
                    : "bg-white dark:bg-[#111928] border-slate-200 dark:border-slate-800/90 text-slate-700 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/80"
                }`}
              >
                <Icon size={14} className="shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ============================================================ */}
      {/* 3. LOCATION STATUS, MANUAL AREA FALLBACK & MATCHING COUNT    */}
      {/* ============================================================ */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            {locationStatus === "loading" ? (
              <Loader2
                size={16}
                className="text-rose-500 animate-spin shrink-0 mt-0.5 sm:mt-0"
              />
            ) : locationStatus === "granted" ? (
              <Crosshair
                size={16}
                className="text-emerald-500 shrink-0 mt-0.5 sm:mt-0"
              />
            ) : locationStatus === "manual" || locationStatus === "saved" ? (
              <MapPin
                size={16}
                className="text-primary shrink-0 mt-0.5 sm:mt-0"
              />
            ) : (
              <AlertCircle
                size={16}
                className="text-amber-500 shrink-0 mt-0.5 sm:mt-0"
              />
            )}

            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                {locationStatus === "loading" &&
                  "Detecting your current location..."}
                {locationStatus === "granted" &&
                  "Sorted by nearest distance from your current location"}
                {locationStatus === "saved" &&
                  `Sorted by nearest distance from your saved residential location (${locationLabel})`}
                {locationStatus === "manual" &&
                  `Sorted by nearest distance from ${locationLabel}`}
                {locationStatus === "denied" && "Location permission denied"}
                {locationStatus === "unavailable" &&
                  "Current location unavailable"}
              </p>
              {locationMessage && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium leading-relaxed">
                  {locationMessage}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={handleRefreshLocation}
              disabled={locationStatus === "loading"}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                size={12}
                className={locationStatus === "loading" ? "animate-spin" : ""}
              />
              <span>
                {locationStatus === "granted"
                  ? "Refresh Location"
                  : "Use Current Location"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowManualSelector((prev) => !prev)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold transition cursor-pointer"
            >
              {showManualSelector ? "Hide Area Picker" : "Select Street / Ward"}
            </button>
          </div>
        </div>

        {showManualSelector && (
          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 animate-in fade-in">
            <div className="relative space-y-1">
              <label
                htmlFor="healthcare-manual-street"
                className="block text-[11px] font-bold text-slate-600 dark:text-slate-300"
              >
                Search Avadi Street / Locality
              </label>
              <div className="relative">
                <input
                  id="healthcare-manual-street"
                  type="text"
                  value={manualStreetQuery}
                  onChange={(e) => setManualStreetQuery(e.target.value)}
                  placeholder="Type street or area (e.g. CTH Road, Pattabiram)..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-rose-500"
                  autoComplete="off"
                />
                {manualStreetQuery && (
                  <button
                    type="button"
                    onClick={() => setManualStreetQuery("")}
                    aria-label="Clear street search"
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {manualStreetResults.length > 0 && (
                <ul className="mt-1 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-950 max-h-44 overflow-y-auto shadow-lg">
                  {manualStreetResults.map((street) => (
                    <li key={street.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectManualStreet(street)}
                        className="w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition flex items-center justify-between gap-2 text-xs cursor-pointer"
                      >
                        <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                          {street.streetName}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                          Ward {street.wardNo}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-1">
              <label
                htmlFor="healthcare-manual-ward"
                className="block text-[11px] font-bold text-slate-600 dark:text-slate-300"
              >
                Or Select Avadi Ward
              </label>
              <select
                id="healthcare-manual-ward"
                value={selectedManualWardId}
                onChange={(e) => handleSelectManualWard(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-rose-500 cursor-pointer"
              >
                <option value="">Choose an Avadi ward...</option>
                {wards.map((w) => (
                  <option key={w.id} value={String(w.id)}>
                    Ward {w.id} – {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* ============================================================ */}
      {/* EMERGENCY FACILITIES SECTION (Nearest 1 per category)        */}
      {/* ============================================================ */}
      {selectedCategory === "All" &&
        !searchQuery.trim() &&
        !openNowOnly && (
          <div className="space-y-3 pt-1">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xl">🚨</span>
                <div>
                  <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-none flex items-center gap-2 flex-wrap">
                    <span>Emergency Facilities</span>
                    <span className="text-[10px] font-black uppercase tracking-wider bg-rose-50 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 px-2 py-0.5 rounded-full border border-rose-200 dark:border-rose-900">
                      Nearest 4 Categories
                    </span>
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-medium">
                    Nearest hospital, pharmacy, clinic, and pet hospital based
                    on your location.
                  </p>
                </div>
              </div>

              {userCoords && (
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80 px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700 w-fit shrink-0">
                  {locationStatus === "granted"
                    ? "Based on current GPS location"
                    : locationStatus === "saved"
                      ? `Based on saved location (${locationLabel})`
                      : `Based on ${locationLabel}`}
                </span>
              )}
            </div>

            {locationStatus === "loading" && !userCoords ? (
              <SkeletonLoader type="card" count={4} />
            ) : !userCoords ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 leading-relaxed">
                  Allow location access or select your Avadi street/ward above to
                  view the nearest hospital, pharmacy, clinic, and pet hospital.
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleRefreshLocation}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition cursor-pointer"
                  >
                    Use Current Location
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowManualSelector(true)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
                  >
                    Select Street / Ward
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 w-full">
                {emergencyCategorySlots.map((slot) => {
                  if (!slot.facility) {
                    return (
                      <Card
                        key={`emergency-empty-${slot.key}`}
                        className="rounded-3xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-center items-center text-center min-h-[180px] space-y-2"
                      >
                        <span className="text-[11px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">
                          {slot.categoryLabel}
                        </span>
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          {slot.emptyMessage}
                        </p>
                      </Card>
                    );
                  }

                  const facility = slot.facility;
                  const openStatus = checkFacilityOpenStatus(facility);
                  const distStr = formatDistance(facility.distanceKm);
                  const directionsUrl = getDirectionsUrl(
                    facility.latitude,
                    facility.longitude,
                    facility.name,
                    facility.address,
                  );

                  return (
                    <PublicFacilityCard
                      key={`emergency-${slot.key}-${facility.id}`}
                      facility={facility}
                      onClick={() => handleOpenFacilityDetail(facility)}
                      openStatus={openStatus}
                      distStr={distStr}
                      directionsUrl={directionsUrl}
                      t={t}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

      {/* Main Facilities Vertical List */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
            {selectedCategory === "All"
              ? t("allHealthcareHeader")
              : `${selectedCategory} (${filteredFacilities.length})`}
            {openNowOnly && " · Open Now"}
          </h2>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-400 font-semibold">
              {filteredFacilities.length} facilities
            </span>
          </div>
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
                title="Unable to Load Healthcare Facilities"
                description="There was a temporary problem loading healthcare listings from the database. Please refresh or try again later."
                actionText="Refresh Page"
                onAction={() => window.location.reload()}
              />
            </motion.div>
          ) : initialFacilities.length === 0 ? (
            <motion.div
              key="empty-db"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <EmptyState
                icon={HeartPulse}
                title="No Healthcare Facilities Listed Yet"
                description="Approved hospitals, clinics, pharmacies, and diagnostics centres in Avadi will appear here once submitted."
                actionText="Add Healthcare Facility"
                onAction={() => {
                  if (!authUser) {
                    openGuestPrompt("/healthcare/create");
                    return;
                  }
                  router.push("/healthcare/create");
                }}
              />
            </motion.div>
          ) : filteredFacilities.length > 0 ? (
            <motion.div
              key="facilities-grid"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-6"
            >
              {facilitiesWithCoords.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
                  {facilitiesWithCoords.map((facility) => {
                    const openStatus = checkFacilityOpenStatus(facility);
                    const distStr = formatDistance(facility.distanceKm);
                    const directionsUrl = getDirectionsUrl(
                      facility.latitude,
                      facility.longitude,
                      facility.name,
                      facility.address,
                    );

                    return (
                      <PublicFacilityCard
                        key={facility.id}
                        facility={facility}
                        onClick={() => handleOpenFacilityDetail(facility)}
                        openStatus={openStatus}
                        distStr={distStr}
                        directionsUrl={directionsUrl}
                        t={t}
                      />
                    );
                  })}
                </div>
              )}

              {facilitiesWithoutCoords.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h3 className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      Other Listed Facilities ({facilitiesWithoutCoords.length})
                    </h3>
                    <span className="text-[11px] text-slate-400 font-medium">
                      Distance unavailable (location coordinates not provided)
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
                    {facilitiesWithoutCoords.map((facility) => {
                      const openStatus = checkFacilityOpenStatus(facility);
                      const directionsUrl = getDirectionsUrl(
                        facility.latitude,
                        facility.longitude,
                        facility.name,
                        facility.address,
                      );

                      return (
                        <PublicFacilityCard
                          key={facility.id}
                          facility={facility}
                          onClick={() => handleOpenFacilityDetail(facility)}
                          openStatus={openStatus}
                          distStr={null}
                          directionsUrl={directionsUrl}
                          t={t}
                        />
                      );
                    })}
                  </div>
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <EmptyState
                icon={HelpCircle}
                title={t("emptyTitle")}
                description={t("emptyDesc")}
                actionText={t("resetFilter")}
                onAction={() => {
                  setSelectedCategory("All");
                  setSearchQuery("");
                  setOpenNowOnly(false);
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* FACILITY DETAIL MODAL */}
      {selectedFacility &&
        (() => {
          const modalOpenStatus = checkFacilityOpenStatus(selectedFacility);
          const modalDistStr = formatDistance(selectedFacility.distanceKm);
          const modalDirectionsUrl = getDirectionsUrl(
            selectedFacility.latitude,
            selectedFacility.longitude,
            selectedFacility.name,
            selectedFacility.address,
          );

          return (
            <Modal
              isOpen={!!selectedFacility}
              onClose={() => setSelectedFacility(null)}
              title={selectedFacility.name}
            >
              <div className="space-y-4">
                <div className="h-48 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 relative bg-slate-100 dark:bg-slate-800">
                  <img
                    src={selectedFacility.imageUrl}
                    alt={selectedFacility.name}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
                    {selectedFacility.is24x7 && (
                      <span className="bg-rose-600 text-white text-[10px] font-black uppercase px-2.5 py-1 rounded-lg shadow-md flex items-center gap-1">
                        <ShieldAlert size={12} />
                        24/7 Emergency
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between flex-wrap gap-2">
                  <Badge
                    variant={selectedFacility.is24x7 ? "danger" : "secondary"}
                    className="uppercase font-bold"
                  >
                    {selectedFacility.category}
                  </Badge>

                  {/* Open Status & Timings */}
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-wide border shadow-2xs ${
                        modalOpenStatus.isOpen
                          ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          modalOpenStatus.isOpen
                            ? "bg-emerald-500 animate-pulse"
                            : "bg-slate-400"
                        }`}
                      />
                      <span>{modalOpenStatus.label}</span>
                    </span>

                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center">
                      <Clock size={12} className="mr-1 text-rose-500" />
                      <span>{modalOpenStatus.displayTimings}</span>
                    </span>
                  </div>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
                  {selectedFacility.description}
                </p>

                {/* Location & Distance */}
                <div className="bg-slate-50 dark:bg-slate-900/80 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start space-x-2">
                      <MapPin
                        size={15}
                        className="text-rose-500 shrink-0 mt-0.5"
                      />
                      <div>
                        <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200 leading-normal">
                          {selectedFacility.address}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5 font-medium">
                          {formatCardLocality(selectedFacility.address)} · Avadi Corporation
                        </p>
                      </div>
                    </div>
                    {modalDistStr && (
                      <span className="text-[10px] font-extrabold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 shrink-0">
                        {modalDistStr}
                      </span>
                    )}
                  </div>
                </div>

                {/* Appointments & Consultation Fee */}
                {(selectedFacility.appointments ||
                  (selectedFacility.consultationFee !== undefined &&
                    selectedFacility.consultationFee !== null)) && (
                  <div className="bg-slate-50 dark:bg-slate-900/80 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs flex-wrap gap-2">
                    {selectedFacility.appointments && (
                      <div className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-300">
                        <span className="text-slate-400 font-medium">
                          Appointments:
                        </span>
                        <span>{selectedFacility.appointments}</span>
                      </div>
                    )}
                    {selectedFacility.consultationFee !== undefined &&
                      selectedFacility.consultationFee !== null && (
                        <div className="flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                          <span className="text-slate-400 font-medium">
                            Consultation Fee:
                          </span>
                          <span>
                            {selectedFacility.consultationFee === 0
                              ? "Free"
                              : `₹${selectedFacility.consultationFee}`}
                          </span>
                        </div>
                      )}
                  </div>
                )}

                {/* Healthcare Services */}
                {selectedFacility.services &&
                  selectedFacility.services.length > 0 && (
                    <div className="space-y-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Healthcare Services
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedFacility.services.map((srv) => (
                          <span
                            key={srv}
                            className="px-2.5 py-1 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs"
                          >
                            {srv}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                {/* Action Buttons - Green Call Style */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                  {selectedFacility.phone && (
                    <a
                      href={`tel:${selectedFacility.phone}`}
                      className="py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition text-xs flex items-center justify-center space-x-1.5 shadow-sm active:scale-98"
                    >
                      <Phone size={14} />
                      <span>Call ({selectedFacility.phone})</span>
                    </a>
                  )}

                  {selectedFacility.alternatePhone && (
                    <a
                      href={`tel:${selectedFacility.alternatePhone}`}
                      className="py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl font-bold transition text-xs flex items-center justify-center space-x-1.5 shadow-sm border border-slate-200 dark:border-slate-700 active:scale-98"
                    >
                      <Phone size={14} className="text-slate-500" />
                      <span>Alt ({selectedFacility.alternatePhone})</span>
                    </a>
                  )}

                  <a
                    href={modalDirectionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`py-3 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white rounded-xl font-bold transition text-xs flex items-center justify-center space-x-1.5 shadow-sm active:scale-98 ${
                      !selectedFacility.phone ? "col-span-full" : ""
                    }`}
                  >
                    <Navigation size={14} />
                    <span>Open in Google Maps</span>
                  </a>
                </div>
              </div>
            </Modal>
          );
        })()}
    </div>
  );
};
