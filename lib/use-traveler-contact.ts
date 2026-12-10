"use client";

import { useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { sessionFetch } from "@/lib/portal-api-client";

export type TravelerContact = { name: string; email: string; phone: string };

// Longest codes first so "+971" wins over "+97…" style prefixes.
const CALLING_CODES = ["+971", "+966", "+974", "+968", "+973", "+965", "+977", "+880", "+94", "+91", "+65", "+60", "+61", "+44", "+1"];

/** "+918547929822" → { code: "+91", number: "8547929822" }. Unknown prefixes keep the whole number. */
export function splitPhone(phone: string, fallbackCode = "+91") {
  const value = phone.trim().replace(/[^\d+]/g, "");
  const code = CALLING_CODES.find((item) => value.startsWith(item));
  if (code) return { code, number: value.slice(code.length) };
  if (/^\d{10}$/.test(value)) return { code: fallbackCode, number: value };
  return { code: fallbackCode, number: value.replace(/^\+/, "") };
}

/**
 * Loads the signed-in traveller's name, email and phone once and hands them to
 * `onLoad`, so a booking form can prefill the fields that are still empty.
 * Does nothing for guests.
 */
export function useTravelerContact(onLoad: (contact: TravelerContact) => void) {
  const { status } = useSession();
  const callback = useRef(onLoad);
  const done = useRef(false);
  useEffect(() => { callback.current = onLoad; });

  useEffect(() => {
    if (status !== "authenticated" || done.current) return;
    done.current = true;
    sessionFetch("/api/storefront", { method: "POST", body: JSON.stringify({ operation: "getTravelerContact", args: [] }) })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => { if (payload?.success && payload.data) callback.current(payload.data as TravelerContact); })
      .catch(() => undefined);
  }, [status]);
}
