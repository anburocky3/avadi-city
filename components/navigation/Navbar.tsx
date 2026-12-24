"use client";

import React, { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import {
  Sun,
  Moon,
  Bell,
  Menu,
  User,
  LogOut,
  MapPin,
  ChevronDown,
  ShieldCheck,
  LifeBuoy,
} from "lucide-react";

// Context & Theme imports
import { useWard } from "@/context/wardContext";
import { useNotification } from "@/features/notifications/context/NotificationContext";
import { useTheme } from "@teispace/next-themes/client";

// Component imports
import { Modal } from "@/components/shared-components";
import { getSafeRedirectPath } from "@/lib/guest-access";

const WardSelector = dynamic(
  () => import("../ward-selector").then((mod) => mod.WardSelector),
  { ssr: false },
);

export interface NavbarProps {
  onMenuClick: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onMenuClick }) => {
  const router = useRouter();
  const pathname = usePathname();
  const loginHref = `/login?redirect=${encodeURIComponent(getSafeRedirectPath(pathname, "/dashboard"))}`;
  const registerHref = `/get-started?redirect=${encodeURIComponent(getSafeRedirectPath(pathname, "/dashboard"))}`;

  // 1. Single unified hook call extracting Auth & Civic state
  const {
    authUser,
    isAuthenticated,
    logout,
    activeWard,
    isLoadingAuth,
    alerts = [],
    readAlerts = [],
    dismissedAlerts = [],
  } = useWard();

  // --- Hydration Mounting Safety State ---
  const [mounted, setMounted] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isWardModalOpen, setIsWardModalOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);

    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Theme Hook
  const { setTheme, resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const toggleTheme = () => setTheme(isDark ? "light" : "dark");

  // Derived user details from live backend auth state
  const userName = authUser?.name || "";
  const userInitial = userName.charAt(0).toUpperCase();
  const currentWardId = authUser?.wardNumber || activeWard?.id;

  // Unread alerts calculation
  const unreadAlertsCount = alerts.filter(
    (alert) =>
      !readAlerts.includes(alert.id) && !dismissedAlerts.includes(alert.id),
  ).length;

  // Reuse centralized notification state instead of duplicate claim polling
  const { pendingIncoming, acceptedOutgoing } = useNotification();
  const pendingClaimsCount = pendingIncoming.length;
  const acceptedClaimsCount = acceptedOutgoing.length;

  const totalNotificationCount =
    unreadAlertsCount + pendingClaimsCount + acceptedClaimsCount;

  // Execute backend session logout
  const handleLogout = async () => {
    setIsDropdownOpen(false);
    await logout();
  };

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between shadow-2xs">
        {/* Left Section: Menu Button & Compact App Logo */}
        <div className="flex items-center space-x-2 sm:space-x-3 min-w-0">
          <button
            onClick={onMenuClick}
            className="p-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition active:scale-95 cursor-pointer flex items-center justify-center shrink-0"
            aria-label="Open menu"
          >
            <Menu size={20} />
          </button>

          <div
            className="flex items-center space-x-2.5 cursor-pointer group min-w-0"
            onClick={() => router.push("/dashboard")}
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-0.5 shadow-xs flex items-center justify-center overflow-hidden shrink-0 group-hover:scale-105 transition">
              <img
                src="/logo.png"
                alt="AVADI CITY Logo"
                className="w-full h-full object-cover object-center rounded-lg"
              />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-black text-base tracking-tight text-slate-900 dark:text-white leading-tight truncate">
                AVADI <span className="text-primary font-black">CITY</span>
              </span>
              {/* <span className="text-[8px] sm:text-[9px] font-extrabold text-slate-400 dark:text-slate-500 tracking-wider uppercase truncate">
                WARD {currentWardId} ·{" "}
                <span className="hidden xs:inline">CONNECTING CITIZENS</span>
              </span> */}
            </div>
          </div>
        </div>

        {/* Right Section: Clean Action Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Action Icons Pill */}
          <div className="flex items-center bg-slate-100/80 dark:bg-slate-800/60 rounded-full border border-slate-200/60 dark:border-slate-800 p-1 gap-1 shadow-2xs">
            {/* Theme Toggle */}
            <button
              onClick={toggleTheme}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition cursor-pointer active:scale-90"
              aria-label="Toggle theme"
            >
              {mounted ? (
                isDark ? (
                  <Sun size={16} className="text-amber-400" />
                ) : (
                  <Moon size={16} />
                )
              ) : (
                <div className="w-4 h-4" />
              )}
            </button>

            {/* Notifications Bell */}
            <button
              onClick={() => router.push("/notifications")}
              className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition cursor-pointer active:scale-90"
              aria-label="Notifications"
            >
              <Bell size={16} />
              {totalNotificationCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 bg-rose-500 text-[9px] font-black text-white rounded-full flex items-center justify-center ring-2 ring-white dark:ring-slate-900 animate-pulse">
                  {totalNotificationCount > 9 ? "9+" : totalNotificationCount}
                </span>
              )}
            </button>
          </div>

          {/* User Profile Pill / Guest Sign-In Button */}
          {isLoadingAuth ? (
            <div className="h-10 w-24 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
          ) : isAuthenticated && authUser ? (
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                className="flex items-center gap-2 p-1 sm:px-2.5 sm:py-1.5 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-primary/50 transition cursor-pointer active:scale-95 shadow-2xs"
                aria-label="User Menu"
              >
                {/* 👇 R2 Avatar rendering with smooth initial badge fallback */}
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-linear-to-tr from-indigo-600 via-purple-600 to-violet-600 text-white font-black text-xs flex items-center justify-center shadow-xs shrink-0 overflow-hidden ring-1 ring-black/5 dark:ring-white/10">
                  {authUser.avatar ? (
                    <img
                      src={authUser.avatar}
                      alt={userName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{userInitial}</span>
                  )}
                </div>

                <div className="hidden md:flex flex-col text-left min-w-0 pr-0.5">
                  <div className="flex items-center gap-1">
                    <span className="font-bold text-xs text-slate-900 dark:text-white leading-tight truncate max-w-24">
                      {userName}
                    </span>
                    {authUser.isVerified && (
                      <ShieldCheck
                        size={13}
                        className="text-teal-500 shrink-0"
                      />
                    )}
                  </div>
                  <span className="text-[10px] font-semibold text-slate-400">
                    Ward {currentWardId}
                  </span>
                </div>

                <ChevronDown
                  size={14}
                  className="text-slate-400 shrink-0 hidden sm:block mr-1"
                />
              </button>

              {/* Floating Dropdown Menu (Optimized for mobile thumbs) */}
              {isDropdownOpen && (
                <div className="absolute right-0 mt-2.5 w-60 sm:w-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-200 origin-top-right">
                  <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70">
                    <p className="text-xs font-black text-slate-900 dark:text-white truncate">
                      {userName}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {authUser.email || `Ward ${currentWardId} Resident`}
                    </p>
                  </div>

                  <div className="p-1.5 space-y-0.5 text-xs font-bold">
                    <button
                      onClick={() => {
                        setIsDropdownOpen(false);
                        router.push("/profile");
                      }}
                      className="w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer active:scale-[0.98]"
                    >
                      <User size={16} className="text-primary shrink-0" />
                      <span>My Profile</span>
                    </button>

                    <button
                      onClick={() => {
                        setIsDropdownOpen(false);
                        setIsWardModalOpen(true);
                      }}
                      className="w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer active:scale-[0.98]"
                    >
                      <MapPin size={16} className="text-emerald-500 shrink-0" />
                      <span>Change Ward</span>
                    </button>

                    <button
                      onClick={() => {
                        setIsDropdownOpen(false);
                        router.push("/support");
                      }}
                      className="w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer active:scale-[0.98]"
                    >
                      <LifeBuoy size={16} className="text-cyan-500 shrink-0" />
                      <span>Support</span>
                    </button>
                  </div>

                  <div className="p-1.5 border-t border-slate-100 dark:border-slate-800">
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer font-bold text-xs active:scale-[0.98]"
                    >
                      <LogOut size={16} className="shrink-0" />
                      <span>Logout</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Unauthenticated Guest Mode Indicator & Sign In / Register CTAs */
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <span className="inline-flex items-center px-2 sm:px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 text-[10px] sm:text-[11px] font-extrabold tracking-wide whitespace-nowrap">
                Guest Mode
              </span>
              <Link
                href={loginHref as any}
                className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-primary hover:bg-orange-600 text-white font-extrabold text-[11px] sm:text-xs transition shadow-sm active:scale-95 shrink-0 whitespace-nowrap"
              >
                Sign In
              </Link>
              <Link
                href={registerHref as any}
                className="hidden sm:inline-flex px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-bold text-xs transition active:scale-95 shrink-0 whitespace-nowrap"
              >
                Register
              </Link>
            </div>
          )}
        </div>
      </header>

      {/* Slide up Ward Selector Modal */}
      <Modal
        isOpen={isWardModalOpen}
        onClose={() => setIsWardModalOpen(false)}
        title="Change Active Ward"
      >
        {isWardModalOpen && (
          <WardSelector onClose={() => setIsWardModalOpen(false)} />
        )}
      </Modal>
    </>
  );
};

export default Navbar;
