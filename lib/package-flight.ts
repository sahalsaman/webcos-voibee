import type { BookingDraft } from "@/components/booking/booking-box";

/**
 * Package + flights: the package booking form saves a draft in sessionStorage,
 * the flight pages run in "package mode" (dates and travellers from the draft)
 * and, once the flights are held with the airline, store the hold back on the
 * draft so the review page charges package + flights in one payment.
 */
export const BOOKING_DRAFT_KEY = "voibee-booking-draft";

export type PackageFlightHold = {
  transactionId: number;
  tui: string;
  amount: number;
  checkoutId: string;
  journeys: Array<{ label: string; from: string; to: string; departure: string; airline: string; airlineCode: string; flightNo: string }>;
};

export function readBookingDraft(): BookingDraft | null {
  try { const raw = sessionStorage.getItem(BOOKING_DRAFT_KEY); return raw ? JSON.parse(raw) as BookingDraft : null; } catch { return null; }
}

export function writeBookingDraft(draft: BookingDraft) {
  try { sessionStorage.setItem(BOOKING_DRAFT_KEY, JSON.stringify(draft)); } catch { /* storage unavailable */ }
  // Same-tab listeners (useSyncExternalStore on the review page) refresh on this event.
  window.dispatchEvent(new StorageEvent("storage", { key: BOOKING_DRAFT_KEY }));
}

/** Flight travellers from the package: children with or without bed are CHD, infants INF. */
export function packagePax(draft: Pick<BookingDraft, "adults" | "childrenWithBed" | "childrenWithoutBed" | "infants">) {
  return { adults: Math.max(1, draft.adults), children: draft.childrenWithBed + draft.childrenWithoutBed, infants: draft.infants };
}

/** Flight search for the package dates: round trip from the traveller's city to the destination. */
export function packageFlightsUrl(draft: BookingDraft) {
  const query = new URLSearchParams({ package: draft.slug, tripType: "round-trip" });
  if (draft.travelStartDate) query.set("date", draft.travelStartDate);
  if (draft.travelEndDate) query.set("returnDate", draft.travelEndDate);
  return `/flights?${query.toString()}`;
}

/** Best airport for a place name ("Goa", "Kochi", "Dubai"): exact city, then city/name containing it. */
export function airportForPlace<T extends { code: string; city: string; name: string }>(airports: T[], place?: string) {
  const text = String(place || "").trim().toLowerCase();
  if (!text || /joining direct/.test(text)) return undefined;
  const words = text.split(/[,\-/]/).map((part) => part.trim()).filter(Boolean);
  for (const word of words) {
    const exact = airports.find((airport) => airport.city.toLowerCase() === word || airport.code.toLowerCase() === word);
    if (exact) return exact;
  }
  for (const word of words) {
    const partial = airports.find((airport) => airport.city.toLowerCase().includes(word) || airport.name.toLowerCase().includes(word));
    if (partial) return partial;
  }
  return undefined;
}
