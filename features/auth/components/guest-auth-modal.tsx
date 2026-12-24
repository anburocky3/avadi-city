"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Lock, LogIn, UserPlus } from "lucide-react";
import type { Route } from "next";
import { Modal } from "@/components/shared-components";
import { useGuestPromptStore } from "@/store/useGuestPromptStore";

export default function GuestAuthModal() {
  const router = useRouter();
  const { isOpen, redirectPath, closeGuestPrompt } = useGuestPromptStore();

  const encodedRedirect = encodeURIComponent(redirectPath || "/dashboard");

  const handleNavigate = (targetBase: "/login" | "/get-started") => {
    closeGuestPrompt();
    router.push(`${targetBase}?redirect=${encodedRedirect}` as Route);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={closeGuestPrompt}
      title="Sign in to continue"
      maxWidth="sm:max-w-md"
    >
      <div className="space-y-5 text-center py-2">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-orange-500/10 text-primary border border-orange-500/20 flex items-center justify-center shadow-xs">
          <Lock size={26} />
        </div>

        <div className="space-y-2">
          <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
            Sign in to continue
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 font-medium leading-relaxed max-w-sm mx-auto">
            Create an account or sign in to access this feature and connect with
            your Avadi community.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => handleNavigate("/login")}
            className="w-full py-3 px-4 rounded-2xl bg-primary hover:bg-orange-600 text-white font-black text-xs sm:text-sm shadow-md shadow-primary/20 transition flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
          >
            <LogIn size={16} />
            <span>Sign In</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavigate("/get-started")}
            className="w-full py-3 px-4 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
          >
            <UserPlus size={16} />
            <span>Create Account</span>
          </button>

          <button
            type="button"
            onClick={closeGuestPrompt}
            className="w-full py-2.5 px-4 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800/50 font-bold text-xs transition cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </Modal>
  );
}
