"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as zod from "zod";
import { useTranslations } from "next-intl";
import {
  ShieldAlert,
  Phone,
  Heart,
  AlertOctagon,
  Flame,
  Siren,
  HelpingHand,
  Building2,
  HeartPulse,
  LucideIcon,
  PhoneCall,
  ArrowRight,
  Sparkles,
  UserCheck,
  Laptop,
  MapPin,
  Volume2,
  VolumeX,
  Share2,
  Navigation,
  Copy,
  Check,
  RefreshCw,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import toast from "@/utils/toast";

// Path mapped to shared-components
import { Modal } from "@/components/shared-components";
import { avadiPoliceStationsData } from "@/data/sosContacts";
import {
  trackEvent,
  trackSosDial,
  trackBloodBroadcast,
  AnalyticsEvents,
} from "@/lib/analytics";
import { useBloodRequests } from "../hooks/useBloodRequests";

// --- TYPESCRIPT DEFINITIONS ---

export interface EmergencyContact {
  id: string;
  title: string;
  number: string;
  cardBg?: string;
  iconBg?: string;
  numBadge?: string;
  border?: string;
  subtitle: string;
  iconName: string;
  category?: string;
  accentColor?: string;
}

export interface BloodRequestPayload {
  patientName: string;
  bloodGroup: "A+" | "A-" | "B+" | "B-" | "O+" | "O-" | "AB+" | "AB-";
  hospitalName: string;
  contactNumber: string;
}

export interface SosClientProps {
  initialContacts: EmergencyContact[];
}

// Icon mapping for contacts
const ICON_MAP: Record<string, LucideIcon> = {
  Siren,
  Heart,
  Flame,
  ShieldAlert,
  Building2,
  UserCheck,
  Laptop,
};

// Zod schema for emergency blood request
const bloodRequestSchema = zod.object({
  patientName: zod.string().min(3, { message: "Patient Name is required" }),
  bloodGroup: zod.enum(["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"], {
    error: "Select Blood Group",
  }),
  hospitalName: zod
    .string()
    .min(5, { message: "Hospital Name/Location is required" }),
  contactNumber: zod
    .string()
    .regex(/^[6-9]\d{9}$/, { message: "Enter a valid 10-digit mobile number" }),
});

type BloodFormData = zod.infer<typeof bloodRequestSchema>;

export const SosClient: React.FC<SosClientProps> = ({ initialContacts }) => {
  const t = useTranslations("sos");
  const { addBloodRequest } = useBloodRequests();

  const [activeTab, setActiveTab] = useState<"helplines" | "stations">(
    "helplines",
  );
  const [selectedCallCard, setSelectedCallCard] = useState<{
    title: string;
    number: string;
  } | null>(null);
  const [isBloodModalOpen, setIsBloodModalOpen] = useState<boolean>(false);
  const [showBroadcastAlert, setShowBroadcastAlert] = useState<boolean>(false);
  const [broadcastedData, setBroadcastedData] = useState<BloodFormData | null>(
    null,
  );

  // Live Location Share State
  const [locatingStatus, setLocatingStatus] = useState<string | null>(null);
  const [isLocationModalOpen, setIsLocationModalOpen] =
    useState<boolean>(false);
  const [locationShare, setLocationShare] = useState<{
    lat: number;
    lng: number;
    accuracy?: number;
    mapsLink: string;
    whatsappUrl: string;
    message: string;
  } | null>(null);
  const [locationError, setLocationError] = useState<{
    title: string;
    detail: string;
    code?: "denied" | "insecure" | "unsupported" | "unavailable";
  } | null>(null);
  const [copiedLocation, setCopiedLocation] = useState<boolean>(false);

  // Siren Audio Alarm & Timeout State
  const [isSirenActive, setIsSirenActive] = useState<boolean>(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sirenOscRef = useRef<OscillatorNode | null>(null);
  const sirenOsc2Ref = useRef<OscillatorNode | null>(null);
  const sirenTimerRef = useRef<number | null>(null);
  const callTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isValid },
  } = useForm<BloodFormData>({
    resolver: zodResolver(bloodRequestSchema),
    mode: "onChange",
    defaultValues: {
      patientName: "",
      bloodGroup: "O+",
      hospitalName: "",
      contactNumber: "",
    },
  });

  const municipalityContact = {
    id: "municipality",
    title: t("municipalityTitle") || "AVADI MUNICIPAL HELPLINE",
    number: "1800-425-5111",
    subtitle:
      t("municipalitySubtitle") || "Avadi Municipal Grievance & HQ Control",
  };

  const handleCallTrigger = (card: { title: string; number: string }) => {
    setSelectedCallCard(card);
    trackSosDial(card.title, card.number);

    if (callTimerRef.current) clearTimeout(callTimerRef.current);
    callTimerRef.current = setTimeout(() => {
      window.location.href = `tel:${card.number}`;
    }, 1200);
  };

  const handleBloodSubmit = async (data: BloodFormData) => {
    const ok = addBloodRequest ? await addBloodRequest(data) : false;
    if (!ok) {
      toast.error(
        "Emergency blood request service is currently unavailable. Please call 108 / 112 directly.",
      );
      return;
    }
    trackBloodBroadcast(data.bloodGroup, data.hospitalName);
    setBroadcastedData(data);
    setIsBloodModalOpen(false);
    setShowBroadcastAlert(true);
    reset();

    if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
    alertTimerRef.current = setTimeout(() => {
      setShowBroadcastAlert(false);
    }, 8000);
  };

  const stopAudioHardware = () => {
    if (sirenTimerRef.current) {
      window.clearInterval(sirenTimerRef.current);
      sirenTimerRef.current = null;
    }
    if (sirenOscRef.current) {
      try {
        sirenOscRef.current.stop();
        sirenOscRef.current.disconnect();
      } catch {
        // ignore
      }
      sirenOscRef.current = null;
    }
    if (sirenOsc2Ref.current) {
      try {
        sirenOsc2Ref.current.stop();
        sirenOsc2Ref.current.disconnect();
      } catch {
        // ignore
      }
      sirenOsc2Ref.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // ignore
      }
      audioCtxRef.current = null;
    }
  };

  // --- LOUD & BOLD EMERGENCY SIREN SYNTHESIZER ---
  const toggleSirenAlarm = () => {
    if (isSirenActive) {
      stopAudioHardware();
      setIsSirenActive(false);
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      if (ctx.state === "suspended") {
        void ctx.resume();
      }

      // Dual layered oscillators for a bold, piercing emergency siren
      const leadOsc = ctx.createOscillator();
      const subOsc = ctx.createOscillator();
      const leadGain = ctx.createGain();
      const subGain = ctx.createGain();
      const masterGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const compressor = ctx.createDynamicsCompressor();

      leadOsc.type = "sawtooth";
      subOsc.type = "square";
      leadOsc.frequency.setValueAtTime(640, ctx.currentTime);
      subOsc.frequency.setValueAtTime(320, ctx.currentTime);

      leadGain.gain.setValueAtTime(0.75, ctx.currentTime);
      subGain.gain.setValueAtTime(0.35, ctx.currentTime);

      // Emphasize mid-high frequencies where phone/laptop speakers project loudest
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(3200, ctx.currentTime);
      filter.Q.setValueAtTime(2.5, ctx.currentTime);

      // Dynamics compressor boosts perceived loudness without harsh clipping
      compressor.threshold.setValueAtTime(-12, ctx.currentTime);
      compressor.knee.setValueAtTime(6, ctx.currentTime);
      compressor.ratio.setValueAtTime(12, ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, ctx.currentTime);
      compressor.release.setValueAtTime(0.15, ctx.currentTime);

      masterGain.gain.setValueAtTime(0.95, ctx.currentTime);

      leadOsc.connect(leadGain);
      subOsc.connect(subGain);
      leadGain.connect(filter);
      subGain.connect(filter);
      filter.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      leadOsc.start();
      subOsc.start();

      sirenOscRef.current = leadOsc;
      sirenOsc2Ref.current = subOsc;

      // Smooth continuous wail sweep (640 Hz <-> 1380 Hz)
      const sweep = (high: boolean) => {
        if (!sirenOscRef.current || !sirenOsc2Ref.current || !audioCtxRef.current)
          return;
        const now = audioCtxRef.current.currentTime;
        const targetLead = high ? 1380 : 640;
        const targetSub = high ? 690 : 320;
        sirenOscRef.current.frequency.cancelScheduledValues(now);
        sirenOsc2Ref.current.frequency.cancelScheduledValues(now);
        sirenOscRef.current.frequency.setValueAtTime(
          sirenOscRef.current.frequency.value,
          now,
        );
        sirenOsc2Ref.current.frequency.setValueAtTime(
          sirenOsc2Ref.current.frequency.value,
          now,
        );
        sirenOscRef.current.frequency.linearRampToValueAtTime(
          targetLead,
          now + 0.5,
        );
        sirenOsc2Ref.current.frequency.linearRampToValueAtTime(
          targetSub,
          now + 0.5,
        );
      };

      let high = true;
      sweep(high);
      sirenTimerRef.current = window.setInterval(() => {
        high = !high;
        sweep(high);
      }, 520);

      setIsSirenActive(true);
      trackEvent(AnalyticsEvents.SOS_SIREN_TOGGLED, { active: true });
    } catch (err) {
      console.error("Audio error:", err);
      toast.error("Could not start siren audio. Please check device volume.");
    }
  };

  useEffect(() => {
    return () => {
      stopAudioHardware();
      if (callTimerRef.current) clearTimeout(callTimerRef.current);
      if (alertTimerRef.current) clearTimeout(alertTimerRef.current);
    };
  }, []);

  // --- LIVE LOCATION DISPATCH VIA WHATSAPP ---
  const buildAndShowLocationShare = (pos: GeolocationPosition) => {
    const { latitude, longitude, accuracy } = pos.coords;
    const mapsLink = `https://maps.google.com/?q=${latitude},${longitude}`;
    const message = `🚨 EMERGENCY SOS! I need immediate help in Avadi. My current GPS location: ${mapsLink}`;
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;

    setLocatingStatus(null);
    setLocationError(null);
    setCopiedLocation(false);
    setLocationShare({
      lat: latitude,
      lng: longitude,
      accuracy,
      mapsLink,
      whatsappUrl,
      message,
    });
    setIsLocationModalOpen(true);

    trackEvent(AnalyticsEvents.SOS_GPS_SHARED, {
      latitude,
      longitude,
    });
  };

  const handleLocationFailure = (error: GeolocationPositionError) => {
    setLocatingStatus(null);
    setLocationShare(null);

    if (error.code === error.PERMISSION_DENIED) {
      setLocationError({
        code: "denied",
        title: "Location permission is blocked",
        detail:
          "Please allow Location access in your browser: click the lock/info icon next to the address bar → set Location to Allow → then click Retry below.",
      });
    } else if (error.code === error.POSITION_UNAVAILABLE) {
      setLocationError({
        code: "unavailable",
        title: "GPS location is currently unavailable",
        detail:
          "Turn on Location Services (GPS) on your device and check your internet connection, then click Retry.",
      });
    } else {
      setLocationError({
        code: "unavailable",
        title: "Location request timed out",
        detail:
          "Could not get a GPS fix quickly. Make sure device Location is turned on and click Retry.",
      });
    }
    setIsLocationModalOpen(true);
  };

  const handleShareLocation = async () => {
    setLocationError(null);

    if (typeof window !== "undefined" && !window.isSecureContext) {
      setLocationShare(null);
      setLocationError({
        code: "insecure",
        title: "Secure connection required for GPS",
        detail:
          "Browsers block live location on non-HTTPS addresses. Open this site via HTTPS or http://localhost:3000 to share live GPS.",
      });
      setIsLocationModalOpen(true);
      return;
    }

    if (!navigator.geolocation) {
      setLocationShare(null);
      setLocationError({
        code: "unsupported",
        title: "Geolocation is not supported",
        detail:
          "Your browser does not support GPS location sharing. Please open this page in Chrome or Safari.",
      });
      setIsLocationModalOpen(true);
      return;
    }

    // Detect if user already denied permission so we show clear instructions immediately
    try {
      if (navigator.permissions?.query) {
        const perm = await navigator.permissions.query({
          name: "geolocation",
        });
        if (perm.state === "denied") {
          setLocationShare(null);
          setLocationError({
            code: "denied",
            title: "Location permission is blocked",
            detail:
              "Click the lock/site-settings icon beside the URL → change Location to Allow → then tap Retry.",
          });
          setIsLocationModalOpen(true);
          return;
        }
      }
    } catch {
      // ignore on browsers that do not support permissions query for geolocation
    }

    setLocatingStatus("Requesting location...");

    // 1. Try high-accuracy GPS first
    navigator.geolocation.getCurrentPosition(
      buildAndShowLocationShare,
      (error) => {
        // If permission was explicitly denied, do not retry
        if (error.code === error.PERMISSION_DENIED) {
          handleLocationFailure(error);
          return;
        }
        // 2. Automatic fallback to faster network/coarse location
        setLocatingStatus("Retrying with network location...");
        navigator.geolocation.getCurrentPosition(
          buildAndShowLocationShare,
          handleLocationFailure,
          { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 },
        );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 },
    );
  };

  const handleCopyLocationLink = async () => {
    if (!locationShare) return;
    try {
      await navigator.clipboard.writeText(locationShare.message);
      setCopiedLocation(true);
      toast.success("Location message copied!");
      setTimeout(() => setCopiedLocation(false), 2500);
    } catch {
      toast.error("Could not copy automatically. Please copy the link manually.");
    }
  };

  return (
    <div className="relative p-4 sm:p-6 max-w-2xl mx-auto space-y-6 mb-16 overflow-hidden">
      {/* Dynamic Vibrant Ambient Lights & Glows */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-96 h-80 bg-linear-to-b from-rose-500/25 via-amber-500/20 to-transparent blur-3xl pointer-events-none rounded-full -z-10" />
      <div className="absolute top-36 -left-20 w-72 h-72 bg-blue-500/20 blur-3xl pointer-events-none rounded-full -z-10" />
      <div className="absolute top-72 -right-20 w-72 h-72 bg-emerald-500/20 blur-3xl pointer-events-none rounded-full -z-10" />

      {/* 1. Header Section */}
      <div className="relative text-center space-y-2.5">
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight bg-linear-to-r from-slate-950 via-rose-600 to-indigo-900 dark:from-white dark:via-rose-300 dark:to-indigo-200 bg-clip-text text-transparent">
          {t("title") || "SOS Emergency Hub"}
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed font-medium">
          {t("subtitle") ||
            "Direct rapid helpline connection for Police, Ambulance, Fire, Women Safety & Avadi local stations."}
        </p>
      </div>

      {/* Dynamic Siren Red Alert Banner */}
      <AnimatePresence>
        {showBroadcastAlert && broadcastedData && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -12 }}
            className="p-4 bg-linear-to-r from-red-600 via-rose-600 to-red-700 text-white rounded-3xl shadow-2xl shadow-rose-600/30 border-2 border-white/30 flex items-start gap-3.5 relative overflow-hidden"
          >
            <div className="p-2.5 rounded-2xl bg-white/20 text-white shrink-0 mt-0.5 shadow-inner backdrop-blur-md">
              <AlertOctagon size={24} className="animate-pulse" />
            </div>

            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider bg-white/30 text-white px-2.5 py-0.5 rounded-full border border-white/40 shadow-xs">
                  {t("alertHeader") || "EMERGENCY RED ALERT BROADCASTED"}
                </span>
              </div>
              <h3 className="font-extrabold text-sm text-white">
                Urgent {broadcastedData.bloodGroup} Blood Request Pinned to Feed
              </h3>
              <p className="text-xs text-white/95 leading-normal font-medium">
                Broadcast dispatched to all 48 wards. Local volunteers will
                receive notification details at {broadcastedData.hospitalName}.
              </p>
            </div>

            <button
              onClick={() => setShowBroadcastAlert(false)}
              className="text-white/80 hover:text-white text-sm p-1.5 cursor-pointer transition-colors bg-white/10 hover:bg-white/20 rounded-xl"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 2. Primary 112 SOS Central Glowing Dial Button */}
      <div className="flex flex-col items-center justify-center pt-2 pb-3">
        <div className="relative flex items-center justify-center p-6">
          {/* Outer Multi-layered Radar Pulse Waves */}
          <span className="absolute inset-0 rounded-full bg-rose-500/20 dark:bg-rose-500/35 animate-ping opacity-75 pointer-events-none scale-125" />
          <span className="absolute -inset-4 rounded-full bg-linear-to-r from-rose-500/25 via-red-500/20 to-amber-500/25 blur-xl pointer-events-none animate-pulse" />
          <span className="absolute -inset-1 rounded-full bg-linear-to-tr from-rose-500 via-red-600 to-amber-500 opacity-30 blur-md pointer-events-none" />

          <button
            type="button"
            onClick={() =>
              handleCallTrigger({
                title: "SOS 112 National Emergency",
                number: "112",
              })
            }
            className="group relative w-48 h-48 sm:w-56 sm:h-56 rounded-full bg-linear-to-tr from-rose-600 via-red-600 to-amber-500 hover:from-rose-500 hover:via-red-500 hover:to-amber-400 active:scale-95 text-white shadow-[0_0_50px_rgba(239,68,68,0.5)] hover:shadow-[0_0_70px_rgba(244,63,94,0.7)] flex flex-col items-center justify-center cursor-pointer transition-all duration-300 border-4 border-white dark:border-slate-800 ring-8 ring-rose-500/30 dark:ring-rose-500/40 space-y-1.5 z-10"
          >
            {/* Top Shine Gloss Layer */}
            <div className="absolute top-2 left-6 right-6 h-16 bg-white/20 rounded-t-full blur-xs pointer-events-none" />

            {/* Inner Glass Icon Capsule */}
            <div className="bg-white/25 backdrop-blur-md p-2.5 rounded-full border border-white/40 shadow-lg group-hover:scale-115 transition-transform duration-200">
              <PhoneCall size={26} className="text-white drop-shadow-md" />
            </div>

            <span className="text-5xl sm:text-6xl font-black tracking-tighter leading-none text-white drop-shadow-lg">
              112
            </span>

            <span className="px-3.5 py-1 rounded-full bg-white/25 backdrop-blur-md text-white font-black text-[11px] sm:text-xs tracking-widest uppercase border border-white/40 shadow-sm group-hover:bg-white group-hover:text-rose-600 transition-colors">
              INSTANT CALL 112
            </span>
          </button>
        </div>

        <p className="text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300 mt-2 text-center bg-linear-to-r from-rose-100/90 via-amber-100/80 to-rose-100/90 dark:from-rose-950/70 dark:via-amber-950/60 dark:to-rose-950/70 px-5 py-2 rounded-full border border-rose-300/80 dark:border-rose-800/80 shadow-xs">
          {t("tapInstruction") || "Tap circle for instant 112 emergency call"}
        </p>

        {/* Quick Rapid Action Toolbar (Siren Alarm + Share GPS) */}
        <div className="grid grid-cols-2 gap-3 w-full max-w-lg mt-5">
          {/* 1. Audible Siren Alert Synthesizer */}
          <button
            type="button"
            onClick={toggleSirenAlarm}
            aria-pressed={isSirenActive}
            className={`min-h-12 flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl font-black text-xs sm:text-sm tracking-wide cursor-pointer transition-all border-2 shadow-sm active:scale-[0.98] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 ${
              isSirenActive
                ? "bg-red-600 text-white border-red-300 ring-4 ring-red-500/40 animate-pulse shadow-lg shadow-red-600/50"
                : "bg-white/95 dark:bg-slate-900/95 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-400 dark:border-rose-700 shadow-rose-200/40 dark:shadow-none"
            }`}
          >
            {isSirenActive ? (
              <>
                <VolumeX size={18} className="shrink-0 animate-spin" />
                <span className="truncate">STOP ALARM</span>
              </>
            ) : (
              <>
                <Volume2
                  size={18}
                  className="shrink-0 text-rose-600 dark:text-rose-400"
                />
                <span className="truncate">SOUND SIREN</span>
              </>
            )}
          </button>

          {/* 2. Instant WhatsApp Live GPS Share */}
          <button
            type="button"
            onClick={handleShareLocation}
            className="min-h-12 flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl font-extrabold text-xs sm:text-sm tracking-wide cursor-pointer transition-all border-2 border-emerald-400/70 dark:border-emerald-700 bg-linear-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm shadow-emerald-600/25 active:scale-[0.98] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
          >
            <Navigation size={18} className="shrink-0 animate-pulse" />
            <span className="truncate">
              {locatingStatus ? "Locating..." : "SHARE LIVE GPS"}
            </span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs: Helplines vs Local Police Stations */}
      <div
        role="tablist"
        aria-label="Emergency directory sections"
        className="grid grid-cols-2 items-stretch gap-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-800 shadow-inner"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "helplines"}
          onClick={() => setActiveTab("helplines")}
          className={`min-h-13 w-full py-3 px-3 sm:px-4 rounded-xl font-extrabold text-xs sm:text-[13px] tracking-wide transition-all cursor-pointer flex items-center justify-center gap-2 text-center leading-snug focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-1 ${
            activeTab === "helplines"
              ? "bg-linear-to-r from-rose-600 to-red-600 text-white shadow-md shadow-rose-600/30 border border-white/20"
              : "bg-white/70 dark:bg-slate-800/50 text-slate-700 dark:text-slate-300 border border-transparent hover:border-slate-300 dark:hover:border-slate-700 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <Sparkles size={16} className="shrink-0" />
          <span>DIRECT HELPLINES</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "stations"}
          onClick={() => setActiveTab("stations")}
          className={`min-h-13 w-full py-3 px-3 sm:px-4 rounded-xl font-extrabold text-xs sm:text-[13px] tracking-wide transition-all cursor-pointer flex items-center justify-center gap-2 text-center leading-snug focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 ${
            activeTab === "stations"
              ? "bg-linear-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/30 border border-white/20"
              : "bg-white/70 dark:bg-slate-800/50 text-slate-700 dark:text-slate-300 border border-transparent hover:border-slate-300 dark:hover:border-slate-700 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <Building2 size={16} className="shrink-0" />
          <span>AVADI POLICE STATIONS</span>
        </button>
      </div>

      {/* 3. Emergency Contacts / Helplines Tab Content */}
      {activeTab === "helplines" ? (
        <div role="tabpanel" className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Sparkles size={14} className="text-rose-500 shrink-0" />
              State &amp; Rapid Emergency Lines
            </h2>
            <span className="text-[10px] font-black text-rose-600 dark:text-rose-400 uppercase bg-rose-50 dark:bg-rose-950/60 px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-900 whitespace-nowrap shrink-0">
              Toll-Free 24/7
            </span>
          </div>

          <div className="grid grid-cols-1 min-[390px]:grid-cols-2 gap-3.5">
            {initialContacts.map((contact) => {
              const IconComp = ICON_MAP[contact.iconName] || ShieldAlert;
              return (
                <button
                  type="button"
                  key={contact.id}
                  onClick={() =>
                    handleCallTrigger({
                      title: contact.title,
                      number: contact.number,
                    })
                  }
                  className={`group w-full text-left rounded-2xl p-4 ${contact.cardBg} ${contact.border} cursor-pointer transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] flex flex-col justify-between min-h-42 gap-3 relative overflow-hidden backdrop-blur-md min-w-0 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${contact.iconBg} group-hover:scale-110 transition-transform duration-200`}
                    >
                      <IconComp size={20} />
                    </div>
                    <span
                      className={`${contact.numBadge} whitespace-nowrap text-[11px] sm:text-xs`}
                    >
                      {contact.number}
                    </span>
                  </div>

                  <div className="w-full min-w-0">
                    <h3 className="font-black text-xs sm:text-sm text-slate-950 dark:text-white tracking-tight leading-snug">
                      {contact.title}
                    </h3>
                    <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate mt-0.5">
                      {contact.subtitle}
                    </p>
                  </div>

                  {/* Micro Call Now Pill */}
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-600 dark:text-slate-300 group-hover:text-slate-950 dark:group-hover:text-white transition-colors pt-2 border-t border-slate-200/60 dark:border-slate-700/60 w-full">
                    <Phone size={12} className="shrink-0" />
                    <span>TAP TO CALL</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* Avadi Local Police Stations Directory Tab Content */
        <div role="tabpanel" className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <ShieldAlert size={14} className="text-blue-500 shrink-0" />
              Avadi Police Commissionerate Stations
            </h2>
            <span className="text-[10px] font-black text-blue-600 dark:text-blue-400 uppercase bg-blue-50 dark:bg-blue-950/60 px-2.5 py-1 rounded-lg border border-blue-200 dark:border-blue-900 whitespace-nowrap shrink-0">
              Direct Desk Lines
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3.5">
            {avadiPoliceStationsData.map((station) => (
              <div
                key={station.id}
                className="p-4 rounded-2xl bg-white/90 dark:bg-slate-900/90 border-2 border-slate-200 dark:border-slate-800 hover:border-blue-500 dark:hover:border-blue-500 shadow-sm hover:shadow-md transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 group backdrop-blur-md"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-linear-to-tr from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/25 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <ShieldAlert size={20} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-black text-xs sm:text-sm text-slate-950 dark:text-white leading-snug">
                      {station.name}
                    </h3>
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-start gap-1 mt-1">
                      <MapPin
                        size={12}
                        className="text-rose-500 shrink-0 mt-0.5"
                      />
                      <span>
                        {station.location} · {station.landmark}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 w-full sm:w-auto shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() =>
                      handleCallTrigger({
                        title: station.name,
                        number: station.phone,
                      })
                    }
                    className="flex-1 sm:flex-initial min-h-11 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-mono font-bold text-xs sm:text-sm shadow-sm shadow-blue-600/25 cursor-pointer active:scale-95 transition-all whitespace-nowrap focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                  >
                    <Phone size={14} className="shrink-0" />
                    <span>{station.phone}</span>
                  </button>
                  {station.officerPhone && station.officerPhone !== "103" && (
                    <button
                      type="button"
                      onClick={() =>
                        handleCallTrigger({
                          title: `${station.name} Control`,
                          number: station.officerPhone,
                        })
                      }
                      aria-label={`Call secondary helpline for ${station.name}`}
                      className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer active:scale-95 transition-all shrink-0 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                      title="Secondary Helpline"
                    >
                      <PhoneCall size={16} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Avadi Municipality Helpline Card */}
      <button
        type="button"
        onClick={() => handleCallTrigger(municipalityContact)}
        className="w-full text-left p-4 min-h-16 rounded-2xl bg-linear-to-r from-blue-600/10 via-indigo-600/15 to-violet-600/10 dark:from-slate-900 dark:via-indigo-950/50 dark:to-slate-900 border-2 border-indigo-300/80 dark:border-indigo-800/80 hover:border-indigo-500 dark:hover:border-indigo-500 shadow-sm hover:shadow-xl hover:shadow-indigo-500/15 transition-all flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 cursor-pointer active:scale-[0.99] group hover:-translate-y-0.5 backdrop-blur-md overflow-hidden focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-linear-to-tr from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-600/30 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform duration-200">
            <Building2 size={20} />
          </div>
          <div className="text-left min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="font-black text-xs sm:text-sm text-slate-950 dark:text-white tracking-tight">
                {municipalityContact.title}
              </h3>
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-lg bg-indigo-600 text-white shadow-xs whitespace-nowrap shrink-0">
                TOLL-FREE
              </span>
            </div>
            <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate mt-0.5">
              {municipalityContact.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 w-full sm:w-auto shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-indigo-200/50 dark:border-indigo-800/40">
          <span className="min-h-10 inline-flex items-center gap-2 font-mono text-xs sm:text-sm font-black px-4 py-2 rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-600/30 whitespace-nowrap">
            <Phone size={14} className="shrink-0" />
            <span>{municipalityContact.number}</span>
          </span>
        </div>
      </button>

      {/* 5. Additional Civic Support Utilities (Urgent Blood + 24/7 Healthcare) */}
      <div className="space-y-3.5 pt-1">
        {/* Request Urgent Blood Donor Button */}
        <button
          type="button"
          onClick={() => setIsBloodModalOpen(true)}
          className="w-full min-h-14 py-4 px-5 bg-linear-to-r from-red-600 via-rose-600 to-red-700 hover:from-red-500 hover:via-rose-500 hover:to-red-600 text-white rounded-2xl font-black shadow-lg shadow-rose-600/30 hover:shadow-xl hover:shadow-rose-600/40 active:scale-[0.99] transition-all text-xs sm:text-sm flex items-center justify-center gap-3 cursor-pointer border-2 border-white/30 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
        >
          <HelpingHand size={20} className="shrink-0 animate-pulse" />
          <span className="tracking-wide">
            {t("requestBloodBtn") || "REQUEST URGENT BLOOD DONOR"}
          </span>
        </button>

        {/* 24/7 Hospitals & Pharmacies Directory Link Card */}
        <Link
          href="/healthcare"
          className="w-full min-h-16 p-4 rounded-2xl bg-linear-to-r from-slate-950 via-slate-900 to-indigo-950 text-white border-2 border-rose-500/40 hover:border-rose-400 shadow-lg shadow-indigo-950/30 hover:shadow-xl transition-all flex items-center justify-between gap-3 group cursor-pointer text-left hover:-translate-y-0.5 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:ring-offset-2"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-rose-600 text-white border border-rose-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform duration-200 shadow-md shadow-rose-600/40">
              <HeartPulse size={20} className="animate-pulse" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-black text-xs sm:text-sm text-white tracking-tight">
                  {t("healthcareBannerTitle") || "24/7 HOSPITALS & PHARMACIES"}
                </h3>
                <span className="bg-linear-to-r from-rose-500 to-pink-500 text-white text-[10px] font-black uppercase px-2 py-0.5 rounded-lg shadow-xs shrink-0">
                  {t("medicalBadge") || "Medical"}
                </span>
              </div>
              <p className="text-[11px] font-semibold text-slate-300 line-clamp-1 mt-0.5">
                {t("healthcareBannerSubtitle") ||
                  "Find medical locations, ICU availability & emergency contacts in Avadi"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs font-bold text-rose-400 group-hover:text-rose-300 transition-colors shrink-0 pl-2">
            <span className="hidden min-[380px]:inline">
              {t("viewList") || "View List"}
            </span>
            <ArrowRight
              size={16}
              className="group-hover:translate-x-1 transition-transform"
            />
          </div>
        </Link>
      </div>

      {/* Mock Dial Confirmation Modal */}
      {selectedCallCard && (
        <Modal
          isOpen={!!selectedCallCard}
          onClose={() => setSelectedCallCard(null)}
          title={t("modalDialTitle") || "Connecting Rapid Line"}
        >
          <div className="text-center py-6 flex flex-col items-center space-y-4">
            <div className="w-18 h-18 rounded-3xl bg-linear-to-tr from-rose-500 to-red-600 text-white flex items-center justify-center shadow-xl shadow-rose-500/35 border-2 border-white/40 animate-pulse">
              <PhoneCall size={30} />
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 px-3 py-1 rounded-full border border-rose-200 dark:border-rose-900">
                {t("connectingCall") || "CONNECTING CALL"}
              </span>
              <h3 className="font-black text-xl text-slate-900 dark:text-white pt-2">
                {selectedCallCard.title}
              </h3>
              <p className="text-xl font-mono font-black text-rose-600 dark:text-rose-400">
                {selectedCallCard.number}
              </p>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed font-medium">
              {t("dialHelpInfo") ||
                "Triggering instant dialing on mobile device or system phone application."}
            </p>

            <button
              onClick={() => {
                if (callTimerRef.current) {
                  clearTimeout(callTimerRef.current);
                  callTimerRef.current = null;
                }
                setSelectedCallCard(null);
              }}
              className="w-full py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-2xl font-bold transition text-xs cursor-pointer"
            >
              {t("cancelCall") || "Cancel"}
            </button>
          </div>
        </Modal>
      )}

      {/* Request Urgent Blood Dialog Form Modal */}
      <Modal
        isOpen={isBloodModalOpen}
        onClose={() => setIsBloodModalOpen(false)}
        title={t("modalBloodTitle") || "Broadcast Urgent Blood Request"}
      >
        <form
          onSubmit={handleSubmit(handleBloodSubmit)}
          className="space-y-4 pt-1"
        >
          <div className="space-y-1.5">
            <label className="text-[11px] font-extrabold text-slate-700 dark:text-slate-300">
              {t("patientNameLabel") || "Patient Full Name"}
            </label>
            <input
              type="text"
              placeholder="e.g. Ramesh Babu"
              {...register("patientName")}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs focus:outline-hidden focus:ring-2 focus:ring-rose-500"
            />
            {errors.patientName && (
              <p className="text-[10px] text-rose-500 font-bold">
                {errors.patientName.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[11px] font-extrabold text-slate-700 dark:text-slate-300">
                {t("bloodGroupLabel") || "Blood Group Required"}
              </label>
              <select
                {...register("bloodGroup")}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs focus:outline-hidden focus:ring-2 focus:ring-rose-500 font-bold"
              >
                <option value="A+">A+ (Positive)</option>
                <option value="A-">A- (Negative)</option>
                <option value="B+">B+ (Positive)</option>
                <option value="B-">B- (Negative)</option>
                <option value="O+">O+ (Positive)</option>
                <option value="O-">O- (Negative)</option>
                <option value="AB+">AB+ (Positive)</option>
                <option value="AB-">AB- (Negative)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-extrabold text-slate-700 dark:text-slate-300">
                {t("contactPhoneLabel") || "Attendant Contact Mobile"}
              </label>
              <input
                type="tel"
                placeholder="10-digit mobile"
                {...register("contactNumber")}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs focus:outline-hidden focus:ring-2 focus:ring-rose-500 font-mono font-bold"
              />
              {errors.contactNumber && (
                <p className="text-[10px] text-rose-500 font-bold">
                  {errors.contactNumber.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-extrabold text-slate-700 dark:text-slate-300">
              {t("hospitalLabel") || "Hospital Name & Branch"}
            </label>
            <input
              type="text"
              placeholder="e.g. Government Hospital, Avadi"
              {...register("hospitalName")}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs focus:outline-hidden focus:ring-2 focus:ring-rose-500"
            />
            {errors.hospitalName && (
              <p className="text-[10px] text-rose-500 font-bold">
                {errors.hospitalName.message}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={!isValid}
            className="w-full py-3.5 bg-linear-to-r from-red-600 via-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white disabled:opacity-50 rounded-2xl font-black shadow-lg shadow-rose-600/35 transition text-xs cursor-pointer mt-2"
          >
            {t("submitBroadcastBtn") || "Broadcast Red Alert"}
          </button>
        </form>
      </Modal>

      {/* Live GPS Location Share Modal (WhatsApp + Copy + Retry) */}
      <Modal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
        title={
          locationShare
            ? "Share Live Location on WhatsApp"
            : "Location Access Needed"
        }
      >
        {locationShare ? (
          <div className="space-y-4 pt-1">
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-200 dark:border-emerald-800/70 space-y-2">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-black text-xs uppercase tracking-wider">
                <MapPin size={15} className="shrink-0" />
                <span>GPS Coordinates Ready</span>
              </div>
              <p className="font-mono font-bold text-xs sm:text-sm text-slate-900 dark:text-white break-all">
                {locationShare.lat.toFixed(6)}, {locationShare.lng.toFixed(6)}
              </p>
              {typeof locationShare.accuracy === "number" && (
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Accuracy: ±{Math.round(locationShare.accuracy)} meters
                </p>
              )}
            </div>

            <a
              href={locationShare.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-13 py-3.5 px-4 rounded-2xl bg-linear-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 transition active:scale-[0.99]"
            >
              <Share2 size={18} className="shrink-0" />
              <span>SEND ON WHATSAPP</span>
            </a>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleCopyLocationLink}
                className="min-h-11 px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
              >
                {copiedLocation ? (
                  <>
                    <Check size={15} className="text-emerald-600" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy size={15} />
                    <span>Copy Message</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleShareLocation}
                disabled={!!locatingStatus}
                className="min-h-11 px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition disabled:opacity-60"
              >
                <RefreshCw
                  size={15}
                  className={locatingStatus ? "animate-spin" : ""}
                />
                <span>{locatingStatus ? "Updating..." : "Refresh GPS"}</span>
              </button>
            </div>
          </div>
        ) : locationError ? (
          <div className="space-y-4 pt-1">
            <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-200 dark:border-rose-800/70 space-y-2">
              <h3 className="font-black text-sm text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertOctagon size={18} className="shrink-0" />
                <span>{locationError.title}</span>
              </h3>
              <p className="text-xs font-medium text-slate-700 dark:text-slate-200 leading-relaxed">
                {locationError.detail}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={handleShareLocation}
                disabled={!!locatingStatus}
                className="flex-1 min-h-12 py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-60"
              >
                <RefreshCw
                  size={16}
                  className={locatingStatus ? "animate-spin" : ""}
                />
                <span>{locatingStatus ? "Locating..." : "Allow & Retry GPS"}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsLocationModalOpen(false)}
                className="min-h-12 py-3 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer transition"
              >
                Close
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
};
