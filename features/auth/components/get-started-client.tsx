"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  User,
  ArrowLeft,
  ArrowRight,
  Phone,
  Mail,
  Key,
  MapPin,
  ShieldAlert,
  Loader2,
  LocateFixed,
  CheckCircle2,
  X,
  Search,
  AlertCircle,
  Check,
  Eye,
  EyeOff,
} from "lucide-react";
import { useState, useEffect, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as zod from "zod";
import { isWithinAvadiBounds } from "@/lib/coordinates";
import { getSafeRedirectPath } from "@/lib/guest-access";
import {
  ALL_AVADI_STREETS,
  ForwardGeocodeCandidate,
  StreetItem,
  StrictWardMatchStatus,
  forwardGeocodeAvadi,
  getAvadiStreetCoordinates,
  reverseGeocodeAvadiStrict,
} from "@/lib/wards";
import Link from "next/link";

const MapLocationPicker = dynamic(
  () => import("@/components/ui/MapLocationPicker"),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-2">
        <div className="w-full h-11 rounded-xl bg-slate-100 dark:bg-slate-800/80 animate-pulse" />
        <div className="w-full h-64 sm:h-72 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-center">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
            <Loader2 size={16} className="animate-spin text-primary" />
            <span>Loading interactive map...</span>
          </div>
        </div>
      </div>
    ),
  },
);

const DEFAULT_AVADI_CENTER = { lat: 13.1169, lng: 80.0972 };
import {
  stepContactSchema,
  stepOtpSchema,
  stepPersonalSchema,
  stepWardSchema,
} from "@/lib/validations/onboarding";
import useToast from "@/hooks/useToast";

// --- TYPES ---
type StepContactData = zod.infer<typeof stepContactSchema>;
type StepOtpData = zod.infer<typeof stepOtpSchema>;
type StepPersonalData = zod.infer<typeof stepPersonalSchema>;
type StepWardData = zod.infer<typeof stepWardSchema>;

type MasterFormData = Partial<
  StepContactData & StepPersonalData & StepWardData
>;

type NotificationPromptStatus =
  | "granted"
  | "denied"
  | "default"
  | "unsupported";

export default function GetStartedClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefilledEmail = searchParams.get("email");

  const toast = useToast();

  // 3-Step Flow: "contact" -> "personal" -> "location"
  const [step, setStep] = useState<"contact" | "personal" | "location">(
    "contact",
  );
  const [formData, setFormData] = useState<MasterFormData>({
    email: prefilledEmail || "",
  });

  // API & Network States
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiError, setApiError] = useState("");

  const [showPassword, setShowPassword] = useState(false);

  // Step 1 Inline OTP States
  const [otpSent, setOtpSent] = useState(false);
  const [demoOtp, setDemoOtp] = useState("");
  const [otpValues, setOtpValues] = useState(["", "", "", ""]);
  const [resendCountdown, setResendCountdown] = useState(30);

  // Step 3 Interactive Map & Location Selection States
  const [streetQuery, setStreetQuery] = useState("");
  const [streetResults, setStreetResults] = useState<StreetItem[]>([]);
  const [osmResults, setOsmResults] = useState<ForwardGeocodeCandidate[]>([]);
  const [isSearchingMap, setIsSearchingMap] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [mapCoords, setMapCoords] = useState<{ lat: number; lng: number }>(
    DEFAULT_AVADI_CENTER,
  );
  const [mapZoom, setMapZoom] = useState(13);
  const [hasSelectedLocation, setHasSelectedLocation] = useState(false);
  const [selectedAddress, setSelectedAddress] = useState("");
  const [selectedLocality, setSelectedLocality] = useState("");
  const [resolvedWardNo, setResolvedWardNo] = useState<number | null>(null);
  const [wardMatchStatus, setWardMatchStatus] = useState<
    "IDLE" | StrictWardMatchStatus
  >("IDLE");
  const [isResolvingLocation, setIsResolvingLocation] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [geocodeError, setGeocodeError] = useState<string | null>(null);

  const geocodeAbortRef = useRef<AbortController | null>(null);
  const geocodeReqSeqRef = useRef(0);
  const searchAbortRef = useRef<AbortController | null>(null);
  const searchReqSeqRef = useRef(0);

  const [isRequestingPermission, setIsRequestingPermission] = useState(false);

  const getEighteenYearsAgoDate = () => {
    const date = new Date();
    date.setFullYear(date.getFullYear() - 18);
    return date.toISOString().split("T")[0];
  };

  // --- FORM HOOKS SETUP ---

  const {
    register: registerContact,
    handleSubmit: handleSubmitContact,
    getValues: getValuesContact,
    setValue: setValueContact,
    formState: { errors: errorsContact, isValid: isValidContact },
  } = useForm<StepContactData>({
    resolver: zodResolver(stepContactSchema),
    mode: "onChange",
    defaultValues: {
      phone: "",
      email: prefilledEmail || "",
    },
  });

  useEffect(() => {
    if (prefilledEmail) {
      setValueContact("email", prefilledEmail, { shouldValidate: true });
      setFormData((prev) => ({ ...prev, email: prefilledEmail }));
    }
  }, [prefilledEmail, setValueContact]);

  const {
    setValue: setValueOtp,
    formState: { errors: errorsOtp },
  } = useForm<StepOtpData>({
    resolver: zodResolver(stepOtpSchema),
    mode: "onChange",
  });

  const {
    register: registerPersonal,
    handleSubmit: handleSubmitPersonal,
    setValue: setValuePersonal,
    watch: watchPersonal,
    formState: { errors: errorsPersonal, isValid: isValidPersonal },
  } = useForm<StepPersonalData>({
    resolver: zodResolver(stepPersonalSchema),
    mode: "onChange",
    defaultValues: {
      name: "",
      password: "",
      gender: "Male",
      dob: "",
      bloodGroup: "",
    },
  });

  const {
    setValue: setValueWard,
    watch: watchWard,
    formState: { isValid: isValidWard },
  } = useForm<StepWardData>({
    resolver: zodResolver(stepWardSchema),
    mode: "onChange",
    defaultValues: {
      wardNumber: 0,
      streetName: "",
      address: "",
      latitude: DEFAULT_AVADI_CENTER.lat,
      longitude: DEFAULT_AVADI_CENTER.lng,
    },
  });

  const currentWardNumber = watchWard("wardNumber");
  const currentStreetName = watchWard("streetName");
  const currentAddress = watchWard("address");
  const currentLatitude = watchWard("latitude");
  const currentLongitude = watchWard("longitude");

  // --- HANDLERS ---

  const fillOtpDigits = useCallback(
    (rawDigits: string, startIndex = 0, nextFocusIndex?: number) => {
      const cleaned = rawDigits.replace(/\D/g, "");
      const nextOtp =
        startIndex === 0 && cleaned.length >= 4
          ? cleaned.slice(0, 4).split("")
          : (() => {
              const copy = [...otpValues];
              for (let i = 0; i < cleaned.length && startIndex + i < 4; i++) {
                copy[startIndex + i] = cleaned[i];
              }
              return copy;
            })();

      const padded = [0, 1, 2, 3].map((i) => nextOtp[i] || "");
      const combined = padded.join("");

      setOtpValues(padded);
      setApiError("");
      setValueOtp("otp", combined, {
        shouldValidate: true,
        shouldDirty: true,
      });

      const targetIndex =
        nextFocusIndex !== undefined
          ? Math.min(3, Math.max(0, nextFocusIndex))
          : Math.min(3, startIndex + Math.max(0, cleaned.length - 1));
      setTimeout(() => {
        document.getElementById(`otp-${targetIndex}`)?.focus();
      }, 0);
    },
    [otpValues, setValueOtp],
  );

  const handleSendOtp = async (data: StepContactData) => {
    const normalizedContact = {
      email: data.email.trim().toLowerCase(),
      phone: data.phone.trim(),
    };

    setIsSubmitting(true);
    setApiError("");
    try {
      const checkRes = await fetch("/api/auth/check-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(normalizedContact),
      });
      const checkResult = await checkRes.json().catch(() => ({}));

      if (checkRes.ok && checkResult.exists) {
        throw new Error("Email or mobile number is already registered.");
      }

      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(normalizedContact),
      });
      const result = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(result.error || "Failed to send verification code.");
      }

      setDemoOtp(typeof result.demoOtp === "string" ? result.demoOtp : "");
      setOtpValues(["", "", "", ""]);
      setValueOtp("email", normalizedContact.email);
      setValueOtp("otp", "");
      setFormData((prev) => ({ ...prev, ...normalizedContact }));
      setOtpSent(true);
      setResendCountdown(30);
      try {
        toast.success(`Verification code sent to ${normalizedContact.email}`);
      } catch {}
    } catch (err: any) {
      const message =
        err instanceof TypeError
          ? "Unable to send verification code. Check your connection and try again."
          : err?.message || "An unexpected error occurred.";
      setApiError(message);
      try {
        toast.error(message);
      } catch {}
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOtpChange = (index: number, val: string) => {
    const digitsOnly = val.replace(/\D/g, "");
    if (!digitsOnly) {
      const nextOtp = [...otpValues];
      nextOtp[index] = "";
      setOtpValues(nextOtp);
      setApiError("");
      setValueOtp("otp", nextOtp.join(""), {
        shouldValidate: true,
        shouldDirty: true,
      });
      return;
    }

    if (digitsOnly.length === 2 && otpValues[index].length === 1) {
      const typedDigit =
        digitsOnly[0] === otpValues[index] ? digitsOnly[1] : digitsOnly[0];
      const nextOtp = [...otpValues];
      nextOtp[index] = typedDigit;
      setOtpValues(nextOtp);
      setApiError("");
      setValueOtp("otp", nextOtp.join(""), {
        shouldValidate: true,
        shouldDirty: true,
      });
      if (index < 3) {
        document.getElementById(`otp-${index + 1}`)?.focus();
      }
      return;
    }

    if (digitsOnly.length > 1) {
      fillOtpDigits(
        digitsOnly,
        digitsOnly.length >= 4 ? 0 : index,
        digitsOnly.length >= 4 ? 3 : Math.min(3, index + digitsOnly.length),
      );
      return;
    }

    const nextOtp = [...otpValues];
    nextOtp[index] = digitsOnly;
    setOtpValues(nextOtp);
    setApiError("");
    setValueOtp("otp", nextOtp.join(""), {
      shouldValidate: true,
      shouldDirty: true,
    });

    if (index < 3) {
      document.getElementById(`otp-${index + 1}`)?.focus();
    }
  };

  const handleOtpPaste = (
    index: number,
    e: React.ClipboardEvent<HTMLInputElement>,
  ) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    e.preventDefault();
    const startIdx = pasted.length >= 4 ? 0 : index;
    const focusIdx =
      pasted.length >= 4 ? 3 : Math.min(3, startIdx + pasted.length - 1);
    fillOtpDigits(pasted.slice(0, 4), startIdx, focusIdx);
  };

  const handleOtpKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === "Backspace" && !otpValues[index] && index > 0) {
      e.preventDefault();
      const nextOtp = [...otpValues];
      nextOtp[index - 1] = "";
      setOtpValues(nextOtp);
      setValueOtp("otp", nextOtp.join(""), {
        shouldValidate: true,
        shouldDirty: true,
      });
      document.getElementById(`otp-${index - 1}`)?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      document.getElementById(`otp-${index - 1}`)?.focus();
    } else if (e.key === "ArrowRight" && index < 3) {
      document.getElementById(`otp-${index + 1}`)?.focus();
    }
  };

  const handleResendOtp = async () => {
    if (resendCountdown > 0 || isSubmitting) return;
    const rawContact = getValuesContact();
    const contactPayload = {
      email: (rawContact.email || formData.email || "").trim().toLowerCase(),
      phone: (rawContact.phone || formData.phone || "").trim(),
    };
    if (!contactPayload.email || !contactPayload.phone) return;

    setIsSubmitting(true);
    setApiError("");
    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(contactPayload),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(result.error || "Failed to resend verification code.");
      }

      setDemoOtp(typeof result.demoOtp === "string" ? result.demoOtp : "");
      setOtpValues(["", "", "", ""]);
      setValueOtp("otp", "");
      setResendCountdown(30);
      setTimeout(() => {
        document.getElementById("otp-0")?.focus();
      }, 0);
      try {
        toast.success(`New verification code sent to ${contactPayload.email}`);
      } catch {}
    } catch (err: any) {
      const message =
        err instanceof TypeError
          ? "Unable to resend your code. Check your connection and try again."
          : err?.message || "Failed to resend code.";
      setApiError(message);
      try {
        toast.error(message);
      } catch {}
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePersonalSubmit = (data: StepPersonalData) => {
    setApiError("");
    setFormData((prev) => ({ ...prev, ...data }));
    setStep("location");
  };

  const syncResolvedLocationToForm = useCallback(
    (payload: {
      lat: number;
      lng: number;
      streetName: string;
      address: string;
      wardNo: number | null;
      status: StrictWardMatchStatus;
    }) => {
      setMapCoords({ lat: payload.lat, lng: payload.lng });
      setHasSelectedLocation(true);
      setSelectedLocality(payload.streetName);
      setSelectedAddress(payload.address);
      setResolvedWardNo(payload.wardNo);
      setWardMatchStatus(payload.status);

      setValueWard("latitude", payload.lat, { shouldValidate: true });
      setValueWard("longitude", payload.lng, { shouldValidate: true });
      setValueWard("streetName", payload.streetName, { shouldValidate: true });
      setValueWard("address", payload.address, { shouldValidate: true });
      setValueWard("wardNumber", payload.wardNo ?? 0, { shouldValidate: true });

      setFormData((prev) => ({
        ...prev,
        latitude: payload.lat,
        longitude: payload.lng,
        streetName: payload.streetName,
        address: payload.address,
        wardNumber: payload.wardNo ?? 0,
      }));
    },
    [setValueWard],
  );

  useEffect(() => {
    return () => {
      geocodeAbortRef.current?.abort();
      searchAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const query = streetQuery.trim();
    if (query.length < 3) {
      searchAbortRef.current?.abort();
      setOsmResults([]);
      setIsSearchingMap(false);
      setSearchError(null);
      return;
    }

    const reqSeq = ++searchReqSeqRef.current;
    const timer = setTimeout(async () => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;
      setIsSearchingMap(true);
      setSearchError(null);

      try {
        const matches = await forwardGeocodeAvadi(query, controller.signal);
        if (reqSeq !== searchReqSeqRef.current) return;
        setOsmResults(matches);
      } catch (err: any) {
        if (err?.name === "AbortError" || reqSeq !== searchReqSeqRef.current) {
          return;
        }
        setOsmResults([]);
        setSearchError(
          "Could not search online map addresses right now. Pick a local street suggestion or drop a pin directly on the map.",
        );
      } finally {
        if (reqSeq === searchReqSeqRef.current) {
          setIsSearchingMap(false);
        }
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [streetQuery]);

  const handleStreetSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setStreetQuery(value);
    setSearchError(null);

    if (!value.trim()) {
      setStreetResults([]);
      setOsmResults([]);
      return;
    }

    const searchTerm = value.toLowerCase().trim();
    const filtered = ALL_AVADI_STREETS.filter((item) =>
      item.streetName.toLowerCase().includes(searchTerm),
    ).slice(0, 8);

    setStreetResults(filtered);
  };

  const handleSelectStreetItem = (item: StreetItem) => {
    searchAbortRef.current?.abort();
    geocodeAbortRef.current?.abort();
    geocodeReqSeqRef.current += 1;

    const coords = getAvadiStreetCoordinates(item);
    const formattedAddress = `${item.streetName}, Avadi, Tamil Nadu`;

    setStreetQuery(item.streetName);
    setStreetResults([]);
    setOsmResults([]);
    setMapError(null);
    setGeocodeError(null);
    setSearchError(null);
    setIsResolvingLocation(false);
    setMapZoom(16);

    syncResolvedLocationToForm({
      lat: coords.lat,
      lng: coords.lng,
      streetName: item.streetName,
      address: formattedAddress,
      wardNo: item.wardNo,
      status: "MATCHED",
    });
  };

  const handleSelectOsmCandidate = (candidate: ForwardGeocodeCandidate) => {
    searchAbortRef.current?.abort();
    geocodeAbortRef.current?.abort();
    geocodeReqSeqRef.current += 1;

    setStreetQuery(candidate.streetName);
    setStreetResults([]);
    setOsmResults([]);
    setMapError(null);
    setGeocodeError(null);
    setSearchError(null);
    setIsResolvingLocation(false);
    setMapZoom(16);

    syncResolvedLocationToForm({
      lat: candidate.lat,
      lng: candidate.lng,
      streetName: candidate.streetName,
      address: candidate.address,
      wardNo: candidate.wardNo,
      status: candidate.status,
    });
  };

  const handleMapLocationSelect = useCallback(
    (lat: number, lng: number) => {
      setApiError("");
      setMapError(null);

      if (!isWithinAvadiBounds(lat, lng)) {
        setMapError(
          "Selected location is outside the supported Avadi area. Please place the pin within Avadi.",
        );
        setWardMatchStatus("OUT_OF_AVADI");
        setResolvedWardNo(null);
        setValueWard("wardNumber", 0, { shouldValidate: true });
        return;
      }

      setMapCoords({ lat, lng });
      setHasSelectedLocation(true);
      setGeocodeError(null);
      setValueWard("latitude", lat, { shouldValidate: true });
      setValueWard("longitude", lng, { shouldValidate: true });
    },
    [setValueWard],
  );

  const handleMapReverseGeocode = useCallback(
    async (lat: number, lng: number) => {
      geocodeAbortRef.current?.abort();
      const controller = new AbortController();
      geocodeAbortRef.current = controller;
      const reqSeq = ++geocodeReqSeqRef.current;

      setIsResolvingLocation(true);
      setGeocodeError(null);
      setStreetResults([]);
      setOsmResults([]);

      try {
        const result = await reverseGeocodeAvadiStrict(
          lat,
          lng,
          controller.signal,
        );
        if (reqSeq !== geocodeReqSeqRef.current) return;

        syncResolvedLocationToForm({
          lat,
          lng,
          streetName: result.streetName,
          address: result.address,
          wardNo: result.wardNo,
          status: result.status,
        });
      } catch (err: any) {
        if (err?.name === "AbortError" || reqSeq !== geocodeReqSeqRef.current) {
          return;
        }
        setResolvedWardNo(null);
        setWardMatchStatus("WARD_NOT_FOUND");
        setSelectedAddress("");
        setSelectedLocality("");
        setValueWard("wardNumber", 0, { shouldValidate: true });
        setValueWard("streetName", "", { shouldValidate: true });
        setValueWard("address", "", { shouldValidate: true });
        setGeocodeError(
          "Unable to reverse-geocode this pin right now. Search your street above or try adjusting the pin.",
        );
      } finally {
        if (reqSeq === geocodeReqSeqRef.current) {
          setIsResolvingLocation(false);
        }
      }
    },
    [setValueWard, syncResolvedLocationToForm],
  );

  const handleCompleteOnboarding = async () => {
    if (
      !hasSelectedLocation ||
      !isWithinAvadiBounds(currentLatitude, currentLongitude)
    ) {
      setApiError(
        "Please select a valid residential location within Avadi on the map.",
      );
      return;
    }

    if (wardMatchStatus !== "MATCHED" || !resolvedWardNo || !isValidWard) {
      setApiError(
        "We could not identify the municipal ward for the selected pin. Please adjust the pin or search your street above.",
      );
      return;
    }

    setApiError("");

    let notificationStatus: NotificationPromptStatus = "unsupported";

    if (typeof window !== "undefined" && "Notification" in window) {
      if (Notification.permission === "default") {
        setIsRequestingPermission(true);
        try {
          notificationStatus = await Notification.requestPermission();
        } catch {
          notificationStatus = "denied";
        } finally {
          setIsRequestingPermission(false);
        }
      } else {
        notificationStatus = Notification.permission;
      }
    }

    setIsSubmitting(true);
    try {
      const payload = {
        ...formData,
        wardNumber: currentWardNumber,
        streetName: currentStreetName,
        address: currentAddress,
        latitude: currentLatitude,
        longitude: currentLongitude,
        notification_enabled: notificationStatus === "granted",
        notification_permission: notificationStatus,
      };

      const res = await fetch("/api/auth/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await res.json();

      if (!res.ok) {
        throw new Error(result.error || "Failed to complete registration.");
      }

      // After successful onboarding, immediately log the user in to set session cookie
      try {
        const loginRes = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: payload.email,
            password: payload.password,
          }),
        });
        const loginResult = await loginRes.json().catch(() => ({}));
        if (!loginRes.ok) {
          // If login failed, surface message but still navigate to login page
          throw new Error(
            loginResult.message || "Registration succeeded but login failed.",
          );
        }

        try {
          toast.success(
            `Welcome ${loginResult.user?.name || ""}`.trim() || "Welcome",
          );
        } catch {}

        // Login successful — refresh and redirect to intended destination or dashboard
        const redirectParam =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("redirect")
            : null;
        try {
          router.refresh();
        } catch {}
        router.push(getSafeRedirectPath(redirectParam, "/dashboard") as any);
      } catch (loginErr: any) {
        // If automatic login fails, send user to login page with error
        setApiError(loginErr.message || "Please login to continue.");
        try {
          toast.error(loginErr.message || "Please login to continue.");
        } catch {}
        router.push("/login");
      }
    } catch (err: any) {
      setApiError(err.message || "An unexpected error occurred while saving.");
      try {
        toast.error(
          err.message || "An unexpected error occurred while saving.",
        );
      } catch {}
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    if (otpSent && resendCountdown > 0) {
      const timer = setTimeout(
        () => setResendCountdown((prev) => prev - 1),
        1000,
      );
      return () => clearTimeout(timer);
    }
  }, [otpSent, resendCountdown]);

  const stepsOrder = ["contact", "personal", "location"];
  const currentStepIdx = stepsOrder.indexOf(step);

  return (
    <div className="min-h-screen w-full bg-slate-100 dark:bg-slate-950 flex flex-col items-center justify-center sm:py-8 sm:px-4 transition-colors duration-300 font-sans select-none">
      <div className="w-full sm:max-w-md min-h-screen sm:min-h-0 bg-white dark:bg-slate-900 sm:border sm:border-slate-200/80 dark:sm:border-slate-800/80 sm:rounded-[36px] shadow-none sm:shadow-2xl flex flex-col justify-between overflow-hidden transition-all duration-300 relative">
        {/* Top App Header & Segmented Progress */}
        <div className="pt-6 pb-5 px-6 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/80 dark:bg-slate-900/80 backdrop-blur-md sticky top-0 z-30 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-11 h-11 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 p-0.5 shadow-md flex items-center justify-center overflow-hidden shrink-0">
                <img
                  src={"/logo.png"}
                  alt="AVADI CITY Logo"
                  className="w-full h-full object-cover object-center rounded-xl"
                />
              </div>
              <div>
                <span className="font-black text-base tracking-tight text-slate-900 dark:text-white block leading-tight">
                  AVADI <span className="text-primary font-black">CITY</span>
                </span>
                <span className="text-[10px] text-slate-400 dark:text-slate-500 font-extrabold tracking-wider uppercase block">
                  Citizen Setup · Step {currentStepIdx + 1} of 3
                </span>
              </div>
            </div>

            <button
              onClick={() => router.push("/")}
              className="p-2 rounded-xl bg-slate-200/60 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white transition cursor-pointer"
              title="Cancel setup"
            >
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            {stepsOrder.map((st, idx) => (
              <div
                key={st}
                className={`h-2 rounded-full transition-all duration-500 ${
                  idx <= currentStepIdx
                    ? "bg-primary shadow-xs shadow-primary/30"
                    : "bg-slate-200/80 dark:bg-slate-800"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Global API Error Alert Banner */}
        <AnimatePresence>
          {apiError && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="mx-6 mt-4 p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-2xl flex items-center space-x-2.5 text-rose-600 dark:text-rose-400 text-xs font-bold"
            >
              <AlertCircle size={18} className="shrink-0" />
              <span className="flex-1 leading-snug">{apiError}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Content Area */}
        <div className="flex-1 px-6 py-6 overflow-y-auto">
          <AnimatePresence mode="wait">
            {step === "contact" ? (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.25 }}
                className="space-y-6"
              >
                <div>
                  <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                    {otpSent ? "Verify code" : "Get started with your phone"}
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 font-medium leading-relaxed">
                    {otpSent
                      ? `We sent a 4-digit verification code to ${getValuesContact().email}`
                      : "We use your mobile number and email to securely verify your identity and deliver critical ward emergency alerts."}
                  </p>
                </div>

                {!otpSent ? (
                  <form
                    onSubmit={handleSubmitContact(handleSendOtp)}
                    className="space-y-5"
                  >
                    <div className="space-y-1.5">
                      <label className="text-sm font-bold text-slate-700 dark:text-slate-300">
                        Email Address *
                      </label>
                      <div className="relative mt-2">
                        <span className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                          <Mail size={18} />
                        </span>
                        <input
                          type="email"
                          placeholder="yourname@example.com"
                          {...registerContact("email")}
                          className="w-full h-12 pl-11 pr-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/50 text-base sm:text-sm font-medium transition"
                        />
                      </div>
                      <small className="block text-[11px] text-slate-400 dark:text-slate-500 font-medium pl-1 pt-1">
                        Email OTP will be sent to this email
                      </small>
                      {errorsContact.email && (
                        <p className="text-xs text-rose-500 font-bold pl-1">
                          {errorsContact.email.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-sm font-bold text-slate-700 dark:text-slate-300">
                        Mobile Number *
                      </label>
                      <div className="relative mt-2">
                        <span className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                          <Phone size={18} />
                        </span>
                        <input
                          type="tel"
                          maxLength={10}
                          placeholder="10-digit phone (e.g. 9876543210)"
                          {...registerContact("phone")}
                          className="w-full h-12 pl-11 pr-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/50 text-base sm:text-sm font-medium transition"
                        />
                      </div>
                      {errorsContact.phone && (
                        <p className="text-xs text-rose-500 font-bold pl-1">
                          {errorsContact.phone.message}
                        </p>
                      )}
                    </div>

                    <div className="pt-4">
                      <button
                        type="submit"
                        disabled={!isValidContact || isSubmitting}
                        className="w-full h-13 bg-primary hover:bg-orange-600 active:scale-[0.98] disabled:opacity-50 text-white rounded-2xl font-bold shadow-lg shadow-primary/25 transition flex items-center justify-center space-x-2 text-sm cursor-pointer"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 size={18} className="animate-spin" />
                            <span>Checking & Sending Code...</span>
                          </>
                        ) : (
                          <>
                            <span>Send OTP Code</span>
                            <ArrowRight size={18} />
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const code = otpValues.join("");
                      if (!/^\d{4}$/.test(code)) return;

                      const rawContact = getValuesContact();
                      const normalizedEmail = (
                        rawContact.email ||
                        formData.email ||
                        ""
                      )
                        .trim()
                        .toLowerCase();
                      const normalizedPhone = (
                        rawContact.phone ||
                        formData.phone ||
                        ""
                      ).trim();

                      setIsSubmitting(true);
                      setApiError("");
                      try {
                        const res = await fetch("/api/auth/verify-otp", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            email: normalizedEmail,
                            otp: code,
                          }),
                        });

                        let result: { error?: string } = {};
                        try {
                          result = await res.json();
                        } catch {
                          result = {};
                        }

                        if (!res.ok) {
                          const errMsg =
                            result.error ||
                            (res.status >= 500
                              ? "Unable to verify your code right now. Please try again."
                              : "Invalid verification code. Please try again.");
                          setApiError(errMsg);
                          try {
                            toast.error(errMsg);
                          } catch {}
                          return;
                        }

                        setFormData((prev) => ({
                          ...prev,
                          email: normalizedEmail,
                          phone: normalizedPhone,
                        }));
                        setStep("personal");
                        try {
                          toast.success("Verification successful");
                        } catch {}
                      } catch {
                        const netMsg =
                          "Unable to verify your code. Check your connection and try again.";
                        setApiError(netMsg);
                        try {
                          toast.error(netMsg);
                        } catch {}
                      } finally {
                        setIsSubmitting(false);
                      }
                    }}
                    className="space-y-6 animate-in fade-in zoom-in-95 duration-200"
                  >
                    {demoOtp && (
                      <div className="p-3.5 bg-blue-500/10 border border-blue-500/20 rounded-2xl flex items-center justify-between px-4">
                        <span className="text-xs text-blue-600 dark:text-blue-400 font-bold">
                          Demo Dev Code:
                        </span>
                        <button
                          type="button"
                          onClick={() => fillOtpDigits(demoOtp, 0, 3)}
                          className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white rounded-xl text-xs font-black tracking-widest transition shadow-sm cursor-pointer"
                        >
                          {demoOtp} (Click to Fill)
                        </button>
                      </div>
                    )}

                    <div className="space-y-4">
                      <div className="flex justify-center space-x-3 sm:space-x-4 mt-2">
                        {[0, 1, 2, 3].map((index) => (
                          <input
                            key={index}
                            id={`otp-${index}`}
                            type="text"
                            inputMode="numeric"
                            autoComplete={index === 0 ? "one-time-code" : "off"}
                            maxLength={index === 0 ? 4 : 1}
                            value={otpValues[index]}
                            onChange={(e) =>
                              handleOtpChange(index, e.target.value)
                            }
                            onPaste={(e) => handleOtpPaste(index, e)}
                            onKeyDown={(e) => handleOtpKeyDown(index, e)}
                            className="w-13 h-13 sm:w-14 sm:h-14 text-center text-xl font-extrabold rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-primary focus:outline-none transition shadow-xs"
                          />
                        ))}
                      </div>

                      <div className="text-center pt-1">
                        {resendCountdown > 0 ? (
                          <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
                            Resend code in{" "}
                            <strong className="text-slate-700 dark:text-slate-300">
                              {resendCountdown}s
                            </strong>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={handleResendOtp}
                            className="text-xs text-primary hover:underline font-bold cursor-pointer disabled:opacity-50"
                          >
                            {isSubmitting
                              ? "Resending..."
                              : "Resend Verification Code"}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex space-x-3 pt-2">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => {
                          setOtpSent(false);
                          setOtpValues(["", "", "", ""]);
                          setValueOtp("otp", "");
                          setApiError("");
                        }}
                        className="h-13 px-5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 active:scale-[0.98] text-slate-700 dark:text-slate-300 rounded-2xl font-bold transition text-sm flex items-center justify-center cursor-pointer"
                        title="Change details"
                      >
                        <ArrowLeft size={18} />
                      </button>
                      <button
                        type="submit"
                        disabled={
                          otpValues.join("").length !== 4 || isSubmitting
                        }
                        className="flex-1 h-13 bg-primary hover:bg-orange-600 active:scale-[0.98] disabled:opacity-50 text-white rounded-2xl font-bold shadow-lg shadow-primary/25 transition flex items-center justify-center space-x-2 text-sm cursor-pointer"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 size={18} className="animate-spin" />
                            <span>Verifying...</span>
                          </>
                        ) : (
                          <>
                            <span>Verify & Proceed</span>
                            <ArrowRight size={18} />
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}
              </motion.div>
            ) : step === "personal" ? (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.25 }}
                className="space-y-6"
              >
                <div>
                  <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                    Tell us about yourself
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 font-medium leading-relaxed">
                    Provide your identity details and set a secure password for
                    future logins.
                  </p>
                </div>

                <form
                  onSubmit={handleSubmitPersonal(handlePersonalSubmit)}
                  className="space-y-5"
                >
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-slate-700 dark:text-slate-300">
                      Full Name *
                    </label>
                    <div className="relative mt-2">
                      <span className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                        <User size={18} />
                      </span>
                      <input
                        type="text"
                        placeholder="Enter your full name"
                        {...registerPersonal("name")}
                        className="w-full h-12 pl-11 pr-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/50 text-base sm:text-sm font-medium transition"
                      />
                    </div>
                    {errorsPersonal.name && (
                      <p className="text-xs text-rose-500 font-bold pl-1">
                        {errorsPersonal.name.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-slate-700 dark:text-slate-300">
                      Secure Password *
                    </label>
                    <div className="relative mt-2">
                      <span className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400">
                        <Key size={18} />
                      </span>
                      <input
                        type={showPassword ? "text" : "password"}
                        placeholder="Create a password (min 6 chars)"
                        {...registerPersonal("password")}
                        className="w-full h-12 pl-11 pr-11 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/50 text-base sm:text-sm font-medium transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute inset-y-0 right-0 pr-4 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded-r-2xl transition"
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                    {errorsPersonal.password && (
                      <p className="text-xs text-rose-500 font-bold pl-1">
                        {errorsPersonal.password.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5 w-full max-w-full">
                    <label className="text-sm font-bold text-slate-700 dark:text-slate-300">
                      Date of Birth *
                    </label>
                    <div className="w-full max-w-full overflow-hidden mt-2">
                      <input
                        type="date"
                        placeholder="DD-MM-YYYY"
                        max={new Date().toISOString().split("T")[0]}
                        {...registerPersonal("dob")}
                        className="w-full max-w-full h-12 px-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/50 text-sm font-medium cursor-pointer transition box-border appearance-none block [&:not(:invalid)]:text-slate-900 [&:not(:invalid)]:dark:text-white"
                      />
                    </div>
                    {errorsPersonal.dob && (
                      <p className="text-xs text-rose-500 font-bold pl-1">
                        {errorsPersonal.dob.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-sm font-bold text-slate-700 dark:text-slate-300">
                      Blood Group *
                    </label>
                    <select
                      {...registerPersonal("bloodGroup")}
                      className="mt-2 w-full h-12 px-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/50 text-base sm:text-sm font-medium cursor-pointer transition"
                    >
                      <option value="" disabled>
                        Select Blood Group
                      </option>
                      {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map(
                        (bg) => (
                          <option key={bg} value={bg}>
                            {bg}
                          </option>
                        ),
                      )}
                    </select>
                    {errorsPersonal.bloodGroup && (
                      <p className="text-xs text-rose-500 font-bold pl-1">
                        {errorsPersonal.bloodGroup.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <label className="text-sm font-bold text-slate-700 dark:text-slate-300">
                      Gender *
                    </label>
                    <div className="grid grid-cols-3 gap-3 mt-2">
                      {["Male", "Female", "Other"].map((g) => {
                        const selectedGender = watchPersonal("gender");
                        const isSelected = selectedGender === g;
                        return (
                          <label
                            key={g}
                            className={`flex items-center justify-center h-12 rounded-2xl border text-sm font-bold cursor-pointer transition-all ${
                              isSelected
                                ? "border-primary bg-orange-50/80 dark:bg-orange-950/30 text-primary ring-2 ring-primary/20 shadow-xs"
                                : "border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60"
                            }`}
                          >
                            <input
                              type="radio"
                              value={g}
                              {...registerPersonal("gender")}
                              className="sr-only"
                              onChange={() =>
                                setValuePersonal("gender", g as any, {
                                  shouldValidate: true,
                                })
                              }
                            />
                            <span className="flex items-center gap-1.5">
                              {isSelected && (
                                <Check size={14} className="stroke-3" />
                              )}
                              <span>{g}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                    {errorsPersonal.gender && (
                      <p className="text-xs text-rose-500 font-bold pl-1">
                        {errorsPersonal.gender.message}
                      </p>
                    )}
                  </div>

                  <div className="flex space-x-3 pt-4">
                    <button
                      type="button"
                      onClick={() => setStep("contact")}
                      className="h-13 px-5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 active:scale-[0.98] text-slate-700 dark:text-slate-300 rounded-2xl font-bold transition text-sm flex items-center justify-center cursor-pointer"
                    >
                      <ArrowLeft size={18} />
                    </button>
                    <button
                      type="submit"
                      disabled={!isValidPersonal}
                      className="flex-1 h-13 bg-primary hover:bg-orange-600 active:scale-[0.98] disabled:opacity-50 text-white rounded-2xl font-bold shadow-lg shadow-primary/25 transition flex items-center justify-center space-x-2 text-sm cursor-pointer"
                    >
                      <span>Continue</span>
                      <ArrowRight size={18} />
                    </button>
                  </div>
                </form>
              </motion.div>
            ) : (
              <motion.div
                key="location"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.25 }}
                className="space-y-5"
              >
                <div>
                  <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                    Where do you live?
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 font-medium leading-relaxed">
                    Select your residential location on the map to receive
                    localized civic alerts and community updates.
                  </p>
                </div>

                {/* Street & Locality Search */}
                <div className="space-y-2 relative">
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      {isSearchingMap ? (
                        <Loader2 size={16} className="animate-spin text-primary" />
                      ) : (
                        <Search size={16} />
                      )}
                    </span>
                    <input
                      type="text"
                      value={streetQuery}
                      onChange={handleStreetSearchChange}
                      placeholder="Search street or locality (e.g. Kamaraj Nagar, MTH Road)..."
                      className="w-full h-11 pl-10 pr-9 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950 text-slate-900 dark:text-white placeholder-slate-400 font-medium text-sm focus:ring-2 focus:ring-primary/50 focus:outline-none transition"
                    />
                    {streetQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setStreetQuery("");
                          setStreetResults([]);
                          setOsmResults([]);
                          setSearchError(null);
                        }}
                        aria-label="Clear location search"
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <X size={16} />
                      </button>
                    )}
                  </div>

                  {searchError && (
                    <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 px-1">
                      {searchError}
                    </p>
                  )}

                  {/* Combined Street & Map Search Suggestions */}
                  {(streetResults.length > 0 || osmResults.length > 0) && (
                    <ul className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/70 bg-white dark:bg-slate-900 shadow-xl max-h-52 overflow-y-auto text-left z-20 relative">
                      {streetResults.map((item) => (
                        <li
                          key={item.id}
                          onClick={() => handleSelectStreetItem(item)}
                          className="px-3.5 py-2.5 hover:bg-orange-50/80 dark:hover:bg-slate-800/80 cursor-pointer flex items-center gap-3 transition group"
                        >
                          <div className="p-1.5 rounded-lg bg-orange-100/70 dark:bg-orange-950/50 text-primary shrink-0 group-hover:bg-primary group-hover:text-white transition">
                            <MapPin size={14} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate capitalize">
                              {item.streetName.toLocaleLowerCase("en-IN")}
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate">
                              Avadi Municipal Area
                            </p>
                          </div>
                        </li>
                      ))}
                      {osmResults.map((candidate) => (
                        <li
                          key={candidate.id}
                          onClick={() => handleSelectOsmCandidate(candidate)}
                          className="px-3.5 py-2.5 hover:bg-orange-50/80 dark:hover:bg-slate-800/80 cursor-pointer flex items-center gap-3 transition group"
                        >
                          <div className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 shrink-0 group-hover:bg-primary group-hover:text-white transition">
                            <LocateFixed size={14} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                              {candidate.streetName}
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate">
                              {candidate.address}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Interactive Map Picker */}
                <div className="space-y-2.5">
                  <MapLocationPicker
                    defaultLat={mapCoords.lat}
                    defaultLng={mapCoords.lng}
                    zoom={mapZoom}
                    notifyOnMount={false}
                    mapHeightClassName="h-64 sm:h-72"
                    currentLocationLabel="Use My Current Location"
                    locationButtonIcon="pin"
                    onLocationSelect={handleMapLocationSelect}
                    onReverseGeocode={handleMapReverseGeocode}
                    onError={(msg) => setMapError(msg)}
                  />

                  {mapError && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-start gap-2">
                      <AlertCircle size={15} className="shrink-0 mt-0.5" />
                      <span>{mapError}</span>
                    </div>
                  )}

                  {geocodeError && (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-semibold flex items-start gap-2">
                      <AlertCircle size={15} className="shrink-0 mt-0.5" />
                      <span>{geocodeError}</span>
                    </div>
                  )}
                </div>

                {/* Selected Location Summary */}
                {isResolvingLocation ? (
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 flex items-center gap-3 text-xs font-bold text-slate-600 dark:text-slate-300">
                    <Loader2 size={16} className="animate-spin text-primary shrink-0" />
                    <span>Resolving residential address & coordinates...</span>
                  </div>
                ) : hasSelectedLocation ? (
                  <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/80 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <p className="text-[10px] font-black uppercase tracking-wider text-primary flex items-center gap-1.5">
                          <MapPin size={12} className="shrink-0" />
                          <span>Selected Location</span>
                        </p>
                        <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug break-words">
                          {selectedAddress ||
                            selectedLocality ||
                            "Pinned Location"}
                        </p>
                      </div>
                      {wardMatchStatus === "MATCHED" && (
                        <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[10px] font-extrabold">
                          <CheckCircle2 size={11} />
                          <span>Verified</span>
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-800/80">
                      <div className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                        <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400 block">
                          Latitude
                        </span>
                        <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200 tabular-nums">
                          {mapCoords.lat.toFixed(6)}
                        </span>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                        <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400 block">
                          Longitude
                        </span>
                        <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200 tabular-nums">
                          {mapCoords.lng.toFixed(6)}
                        </span>
                      </div>
                    </div>

                    {(wardMatchStatus === "OUT_OF_AVADI" ||
                      wardMatchStatus === "WARD_NOT_FOUND") && (
                      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-semibold flex items-start gap-2">
                        <ShieldAlert size={15} className="shrink-0 mt-0.5" />
                        <span>
                          {wardMatchStatus === "OUT_OF_AVADI"
                            ? "Selected location appears outside the supported Avadi area. Please move the pin inside Avadi Corporation limits."
                            : "We could not match this pin to an Avadi ward boundary yet. Please adjust the pin slightly or select your street from the search bar above."}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-3.5 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 text-xs font-medium text-slate-500 dark:text-slate-400 text-center">
                    Click{" "}
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      Use My Current Location
                    </span>
                    , search your street above, or tap anywhere on the map to
                    place your residential pin.
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-4">
                  <div className="flex space-x-3">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setStep("personal")}
                      className="h-13 px-5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 active:scale-[0.98] text-slate-700 dark:text-slate-300 rounded-2xl font-bold transition text-sm flex items-center justify-center cursor-pointer"
                    >
                      <ArrowLeft size={18} />
                    </button>
                    <button
                      type="button"
                      disabled={
                        !hasSelectedLocation ||
                        !isValidWard ||
                        wardMatchStatus !== "MATCHED" ||
                        isResolvingLocation ||
                        isSubmitting ||
                        isRequestingPermission
                      }
                      onClick={handleCompleteOnboarding}
                      className="flex-1 h-13 bg-primary hover:bg-orange-600 active:scale-[0.98] disabled:opacity-50 text-white rounded-2xl font-bold shadow-lg shadow-primary/25 transition flex items-center justify-center space-x-2 text-sm cursor-pointer"
                    >
                      {isRequestingPermission || isSubmitting ? (
                        <>
                          <Loader2 size={18} className="animate-spin" />
                          <span>
                            {isRequestingPermission
                              ? "Requesting Permission..."
                              : "Saving Profile..."}
                          </span>
                        </>
                      ) : (
                        <>
                          <span>Confirm Location & Finish</span>
                          <ArrowRight size={18} />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Bottom App Footer Shell */}
        <div className="py-4 px-6 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50 text-center flex items-center justify-center gap-3 flex-wrap">
          <p className="text-[10px] font-extrabold tracking-widest uppercase text-slate-400 dark:text-slate-500">
            back to{" "}
            <Link href="/" className="text-primary hover:underline">
              Home page
            </Link>
          </p>
          <span className="text-slate-300 dark:text-slate-700 text-[10px]">•</span>
          <Link
            href="/dashboard"
            className="text-[10px] font-extrabold tracking-widest uppercase text-slate-500 dark:text-slate-400 hover:text-primary transition"
          >
            Continue as Guest
          </Link>
        </div>
      </div>
    </div>
  );
}
