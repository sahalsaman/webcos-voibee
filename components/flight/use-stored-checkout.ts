"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { FlightCheckout } from "@/lib/flight-checkout";

const subscribe = (callback: () => void) => { window.addEventListener("storage", callback); return () => window.removeEventListener("storage", callback); };

/**
 * Reads the checkout saved in sessionStorage without a setState-in-effect.
 * `ready` is false during server rendering and hydration.
 */
export function useStoredCheckout(id: string | null) {
  const raw = useSyncExternalStore(subscribe, () => (id ? sessionStorage.getItem(`voibee-flight-checkout:${id}`) : null), () => undefined);
  const checkout = useMemo(() => { if (!raw) return null; try { return JSON.parse(raw) as FlightCheckout; } catch { return null; } }, [raw]);
  return { checkout, ready: raw !== undefined };
}
