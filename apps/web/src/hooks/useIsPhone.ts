"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(max-width: 767px)";

function subscribe(notify: () => void) {
  const query = window.matchMedia(QUERY);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
}

/**
 * True below Tailwind's `md`, i.e. where the one-column phone layout is shown. For
 * showing or hiding something, prefer `md:` classes; this is for behaving differently.
 * (Not the same as useIsMobile, which asks whether the device is a touch device.)
 */
export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}
