"use client";

import { useCallback, useEffect, useRef } from "react";
import {
  parseCoordinateInput,
  shouldAutoTriggerCoordinateSearch,
} from "@/lib/coordinates";

/**
 * Coordinates automatic lookup of pasted or typed lat/lng coordinates without
 * interrupting incomplete keystrokes or leaving dangling timers on unmount.
 */
export function useCoordinateAutoSearch(
  onTrigger: (rawInput: string) => void | Promise<void>,
  delayMs = 550,
) {
  const justPastedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onTriggerRef = useRef(onTrigger);

  useEffect(() => {
    onTriggerRef.current = onTrigger;
  }, [onTrigger]);

  const cancelPending = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => cancelPending, [cancelPending]);

  const markPasted = useCallback(() => {
    justPastedRef.current = true;
  }, []);

  const handleInputChange = useCallback(
    (value: string): boolean => {
      cancelPending();
      const parsedKind = parseCoordinateInput(value).kind;
      const wasPasted = justPastedRef.current;
      justPastedRef.current = false;

      if (parsedKind === "none") {
        return false;
      }

      if (wasPasted) {
        void onTriggerRef.current(value);
        return true;
      }

      if (shouldAutoTriggerCoordinateSearch(value)) {
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          void onTriggerRef.current(value);
        }, delayMs);
      }

      return true;
    },
    [cancelPending, delayMs],
  );

  const handleInputBlur = useCallback(
    (value: string) => {
      cancelPending();
      if (parseCoordinateInput(value).kind === "valid") {
        void onTriggerRef.current(value);
      }
    },
    [cancelPending],
  );

  return {
    cancelPending,
    markPasted,
    handleInputChange,
    handleInputBlur,
  };
}
