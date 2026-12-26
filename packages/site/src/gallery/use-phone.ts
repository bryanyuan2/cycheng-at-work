import { useSyncExternalStore } from "react";
import { PHONE_QUERY } from "./phone-query.ts";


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
