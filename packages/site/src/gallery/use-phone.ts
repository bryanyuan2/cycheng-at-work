import { useSyncExternalStore } from "react";

/** Below Tailwind's `sm` width the tag bar and the year row are one row of two menus (AC-8.74, AC-8.75). */
const PHONE_QUERY = "(max-width: 639.98px)";

function subscribe(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener("change", onChange);
  return () => {
    mq.removeEventListener("change", onChange);
  };
}

function isPhone(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(PHONE_QUERY).matches;
}

/** Whether the viewport is phone-sized, following resizes. */
export function usePhone(): boolean {
  return useSyncExternalStore(subscribe, isPhone, () => false);
}

/** The menus' value for "All"; no tag name holds a NUL character. */
export const ALL_VALUE = "\u0000all";
