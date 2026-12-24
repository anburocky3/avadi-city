import { create } from "zustand";
import { getSafeRedirectPath } from "@/lib/guest-access";

interface GuestPromptState {
  isOpen: boolean;
  redirectPath: string;
  openGuestPrompt: (redirectPath?: string) => void;
  closeGuestPrompt: () => void;
}

export const useGuestPromptStore = create<GuestPromptState>((set) => ({
  isOpen: false,
  redirectPath: "/dashboard",
  openGuestPrompt: (redirectPath) => {
    const fallback =
      typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search}`
        : "/dashboard";
    const safeTarget = getSafeRedirectPath(redirectPath ?? fallback);
    set({ isOpen: true, redirectPath: safeTarget });
  },
  closeGuestPrompt: () => set({ isOpen: false }),
}));
