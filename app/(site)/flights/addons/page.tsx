"use client";

import Link from "next/link";
import { readBookingDraft, writeBookingDraft } from "@/lib/package-flight";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Armchair, ArrowLeft, BriefcaseBusiness, Check, Loader2, Plane, Sparkles, UserRound, UtensilsCrossed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { JourneyTabs } from "@/components/flight/journey-tabs";
import { CheckoutSteps } from "@/components/flight/checkout-steps";
import { useStoredCheckout } from "@/components/flight/use-stored-checkout";
import { portalFlightFetch } from "@/lib/portal-api-client";
import { checkoutCurrency, checkoutJourneys, checkoutNetAmount, clock, dayLabel, legNetAmount, money, saveCheckout, ssrTypeAllowed, supplierFeatures, type CheckoutTraveller, type FlightCheckout, type Json, type SegmentView } from "@/lib/flight-checkout";
import { cn } from "@/lib/utils";

type Category = "seat" | "meal" | "bag" | "other";
type Selection = { legIndex: number; fuid: string; paxId: number; ssid: number; charge: number; label: string; category: Category };
type FlightTab = { key: string; legIndex: number; segment: SegmentView; journeyLabel: string; journeyKey: string; part: string };
type SsrOption = { id: number; code: string; description: string; charge: number; type: string; image: string };

const text = (value: unknown) => (value === null || value === undefined ? "" : String(value)).trim();
const num = (value: unknown) => { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; };
const list = (value: unknown): Json[] => Array.isArray(value) ? value as Json[] : [];
const flightKey = (legIndex: number, fuid: string) => `${legIndex}|${fuid}`;
// SSR Type: 1 meals, 2 baggage, 9 seat; 3 sports, 7 priority baggage (BaggageOutFirst), 8 priority check-in, 24 fast forward → "other".
const categoryOf = (type: string): Category => type === "1" ? "meal" : type === "2" ? "bag" : type === "9" ? "seat" : "other";
const seatPrice = (seat: Json) => num(seat.Fare) + num(seat.Tax);
// Only "Open" seats with AvailStatus true can be sold (FleetBlocked, Reserved, Booked, Unknown, Restricted cannot).
const seatOpen = (seat: Json) => seat.AvailStatus !== false && /^open$/i.test(text(seat.SeatStatus) || "Open");
const digits = (value: unknown) => text(value).replace(/\D/g, "");

// SSR and SeatLayout must not be requested twice in parallel for the same
// TUI (React dev double effects, re-renders): Benzy then answered one call
// with an empty list or "class of service sold out". Share in-flight calls.
const inflight = new Map<string, Promise<Json>>();
function supplier(path: string, body: Json) {
  const key = `${path}:${JSON.stringify(body)}`;
  const existing = inflight.get(key);
  if (existing) return existing;
  const request = callSupplier(path, body);
  inflight.set(key, request);
  // Only concurrent duplicates are shared; a later retry calls Benzy again.
  request.finally(() => inflight.delete(key)).catch(() => undefined);
  return request;
}
async function callSupplier(path: string, body: Json) {
  const response = await portalFlightFetch(path, { method: "POST", body: JSON.stringify(body) });
  const payload = await response.json();
  if (!response.ok || !payload.success) throw new Error(payload.message || "The airline service is unavailable");
  return payload.data as Json;
}

export default function FlightAddonsPage() {
  const router = useRouter();
  const query = useSearchParams();
  const checkoutId = query.get("checkout");
  const { checkout, ready } = useStoredCheckout(checkoutId);
  const [loadingState, setLoading] = useState(true);
  const [notices, setNotices] = useState<string[]>([]);
  const [ssr, setSsr] = useState<Record<string, SsrOption[]>>({});
  const [seats, setSeats] = useState<Record<string, Json[]>>({});
  const [activeFlight, setActiveFlight] = useState(0);
  const [chosenCategory, setCategory] = useState<Category>("seat");
  const [activePax, setActivePax] = useState(1);
  const [selected, setSelected] = useState<Record<string, Selection>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [accepted, setAccepted] = useState({ baggageChange: false, duplicate: false });

  const journeys = useMemo(() => checkout ? checkoutJourneys(checkout) : [], [checkout]);
  // One tab per flight segment: add-ons are sold per flight (FUID), so a
  // connecting journey has a tab for each of its flights.
  const flights: FlightTab[] = useMemo(() => journeys.flatMap((journey) => journey.segments.map((segment, index) => ({
    key: flightKey(journey.legIndex, segment.fuid),
    legIndex: journey.legIndex,
    segment,
    journeyLabel: journey.label,
    journeyKey: journey.key,
    part: journey.segments.length > 1 ? ` · ${index + 1} of ${journey.segments.length}` : "",
  }))), [journeys]);
  // Infants get no seat or meal; they can buy baggage only where WebSettings EnableInfantBaggage is "true".
  const infantBaggage = useMemo(() => Boolean(checkout?.legs.some((leg) => supplierFeatures(leg, checkout.international).infantBaggage)), [checkout]);
  const travellers: CheckoutTraveller[] = useMemo(() => (checkout?.travellers || []).filter((person) => person.kind !== "INF" || infantBaggage), [checkout, infantBaggage]);

  useEffect(() => {
    // Once the itinerary is held its add-ons are fixed; saving the held
    // booking must not call SSR / SeatLayout again.
    if (!checkout || checkout.booking) return;
    let active = true;
    const load = async () => {
      const ssrMap: Record<string, SsrOption[]> = {};
      const seatMap: Record<string, Json[]> = {};
      const problems: string[] = [];
      await Promise.all(checkout.legs.map(async (leg, legIndex) => {
        // SSR and SeatLayout are requested after pricing with a blank Index.
        // One entry per priced trip: a round trip needs OrderID 1 (onward) and
        // 2 (return), otherwise Benzy returns SSR/seats for the onward flight only.
        const tripCount = Math.max(Array.isArray(leg.data?.Trips) ? (leg.data.Trips as Json[]).length : 1, 1);
        const trips = (tui: string) => Array.from({ length: tripCount }, (_, order) => ({ TUI: tui, Amount: 0, OrderID: order + 1, Index: "" }));
        const withFallback = async (path: string, body: (tui: string) => Json) => {
          try { return await supplier(path, body(leg.smartTui || leg.pricingTui)); }
          catch (first) { if (!leg.smartTui || leg.smartTui === leg.pricingTui) throw first; return supplier(path, body(leg.pricingTui)); }
        };
        // WebSettings decides which add-on APIs this airline supports: SSR and
        // SeatLayout are only called when the provider is listed for them.
        const features = supplierFeatures(leg, checkout.international);
        const [ssrResult, seatResult] = await Promise.allSettled([
          // Benzy sometimes answers the first SSR call after pricing with an
          // empty Journey list; the same request succeeds moments later.
          !features.ssr ? Promise.resolve({} as Json) : (async () => {
            for (let attempt = 0; ; attempt += 1) {
              const data = await withFallback("/api/storefront/flights/ssr", (tui) => ({ PaidSSR: true, Source: "LV", Trips: trips(tui) }));
              const segments = list(data.Trips).flatMap((trip) => list(trip.Journey)).flatMap((journey) => list(journey.Segments));
              if (segments.length || attempt >= 2) return data;
              await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
            }
          })(),
          !features.seats ? Promise.resolve({} as Json) : withFallback("/api/storefront/flights/seat-layout", (tui) => ({ Source: "LV", Trips: trips(tui).map((trip) => ({ TUI: trip.TUI, Index: "", OrderID: trip.OrderID })) })),
        ]);
        if (ssrResult.status === "fulfilled") {
          list(ssrResult.value.Trips).forEach((trip) => list(trip.Journey).forEach((journey) => list(journey.Segments).forEach((segment) => {
            const key = flightKey(legIndex, text(segment.FUID));
            ssrMap[key] = [...(ssrMap[key] || []), ...list(segment.SSR).map((item) => ({ id: num(item.ID), code: text(item.Code), description: text(item.Description) || text(item.Code), charge: num(item.Charge), type: text(item.Type), image: text(item.MealImage) }))
              // Each SSR type is sold only for airlines WebSettings enables it for
              // (ShowMeals, ShowBaggage, ShowSports, ShowBaggageOutFirst, ShowPriorityCheckin, ShowFastForward).
              .filter((option) => ssrTypeAllowed(option.type, features))];
          })));
        } else problems.push(`Meals & baggage (flight ${legIndex + 1}): ${ssrResult.reason instanceof Error ? ssrResult.reason.message : "unavailable"}`);
        if (seatResult.status === "fulfilled") {
          const legSegments = journeys.filter((journey) => journey.legIndex === legIndex).flatMap((journey) => journey.segments);
          const layouts = list(seatResult.value.Trips).flatMap((trip) => list(trip.Journey).flatMap((journey) => list(journey.Segments)));
          layouts.forEach((layout, index) => {
            // SeatLayout identifies flights by FlightNo (no FUID); fall back to order.
            const match = legSegments.find((segment) => digits(segment.flightNo.split(" ").pop()) === digits(layout.FlightNo)) || legSegments[index];
            if (match) seatMap[flightKey(legIndex, match.fuid)] = list(layout.Seats);
          });
        } else problems.push(`Seat map (flight ${legIndex + 1}): ${seatResult.reason instanceof Error ? seatResult.reason.message : "unavailable"}`);
      }));
      if (!active) return;
      // Merge only non-empty answers: a later empty SSR/seat reply (Benzy is
      // occasionally empty right after pricing) must not wipe options the
      // traveller is already choosing from.
      setSsr((current) => ({ ...current, ...Object.fromEntries(Object.entries(ssrMap).filter(([, options]) => options.length)) }));
      setSeats((current) => ({ ...current, ...Object.fromEntries(Object.entries(seatMap).filter(([, items]) => items.length)) })); setNotices(problems); setLoading(false);
    };
    void load();
    return () => { active = false; };
  }, [checkout, journeys]);
  const loading = Boolean(checkout) && !checkout?.booking && loadingState;

  const flight = flights[Math.min(activeFlight, Math.max(flights.length - 1, 0))];
  const currency = checkout ? checkoutCurrency(checkout) : "INR";
  const extras = Object.values(selected);
  const extrasTotal = extras.reduce((sum, item) => sum + item.charge, 0);
  const options = flight ? ssr[flight.key] || [] : [];
  const flightSeats = flight ? seats[flight.key] || [] : [];
  const byCategory = (wanted: Category) => options.filter((item) => categoryOf(item.type) === wanted);
  const selectionKey = (slot: string, paxId = activePax) => flight ? `${flight.key}|${paxId}|${slot}` : "";
  const flightDone = (tab: FlightTab) => extras.some((item) => flightKey(item.legIndex, item.fuid) === tab.key);

  function choose(slot: string, item: Omit<Selection, "legIndex" | "fuid" | "paxId">) {
    if (!flight) return;
    const key = selectionKey(slot);
    setSelected((current) => {
      const next = { ...current };
      const removing = next[key]?.ssid === item.ssid;
      if (removing) delete next[key];
      else next[key] = { ...item, legIndex: flight.legIndex, fuid: flight.segment.fuid, paxId: activePax };
      // Connecting journeys: airlines (e.g. IndiGo) sell extra baggage once for
      // the whole journey. The same code on the later flights comes back at
      // charge 0 and must also be sent in CreateItinerary, so mirror it.
      if (item.category === "bag") {
        const code = (ssr[flight.key] || []).find((option) => option.id === item.ssid)?.code;
        flights.filter((other) => other.journeyKey === flight.journeyKey && other.key !== flight.key).forEach((other) => {
          const otherKey = `${other.key}|${activePax}|bag`;
          const match = (ssr[other.key] || []).find((option) => option.code === code && !option.charge);
          if (removing) { if (next[otherKey]?.charge === 0) delete next[otherKey]; return; }
          if (match) next[otherKey] = { ssid: match.id, charge: 0, label: `${match.description} (with ${flight.segment.from}–${flight.segment.to})`, category: "bag", legIndex: other.legIndex, fuid: other.segment.fuid, paxId: activePax };
        });
      }
      return next;
    });
  }
  const seatTakenBy = (ssid: number) => extras.find((item) => item.category === "seat" && flight && flightKey(item.legIndex, item.fuid) === flight.key && item.ssid === ssid);

  async function continueToPayment(options: { baggageChange?: boolean; duplicate?: boolean } = {}) {
    if (!checkout?.travellers?.length || !checkout.contact) { setError({ message: "Traveller details are missing. Go back and complete them." }); return; }
    if (checkout.booking) { goToPayment(checkout, checkout.booking); return; }
    setSubmitting(true); setError(null);
    const contact = checkout.contact;
    const lead = checkout.travellers[0];
    const itineraries = checkout.legs.map((leg, legIndex) => {
      const departure = journeys.find((journey) => journey.legIndex === legIndex)?.departure || "";
      const ageAt = (dob: string) => { const birth = new Date(`${dob}T12:00:00`); const travel = new Date(`${(departure || new Date().toISOString()).slice(0, 10)}T12:00:00`); let age = travel.getFullYear() - birth.getFullYear(); if (travel < new Date(travel.getFullYear(), birth.getMonth(), birth.getDate())) age -= 1; return Math.max(age, 0); };
      const legExtras = extras.filter((item) => item.legIndex === legIndex);
      const features = supplierFeatures(leg, checkout.international);
      // ZeroAmountPurchaseSSR: for listed providers a selected SSR with Charge 0
      // (free meal, connecting-flight baggage mirrored at 0) must be sent in
      // CreateItinerary. Other providers only take chargeable SSRs; seats are
      // always sent.
      const sentExtras = features.zeroAmountSsr ? legExtras : legExtras.filter((item) => item.category === "seat" || item.charge > 0);
      return {
        TUI: leg.pricingTui,
        ServiceEnquiry: "",
        ContactInfo: { Title: lead.title, FName: lead.firstName, LName: lead.lastName, Mobile: contact.mobile, DestMob: "", Phone: contact.mobile, Email: contact.email, Language: "", BaggageChangeAccepted: Boolean(options.baggageChange), Address: contact.address || "", CountryCode: "IN", MobileCountryCode: contact.countryCode, DestMobCountryCode: "", State: contact.state || "", City: contact.city || "", PIN: contact.pin || "", GSTCompanyName: contact.gstCompany || "", GSTTIN: contact.gstNumber || "", GstMobile: contact.gstMobile || "", GSTEmail: contact.gstEmail || "", UpdateProfile: false, ConfirmDuplicateBooking: Boolean(options.duplicate), IsGuest: false, SaveGST: false },
        DestinationContactInfo: { Address1: "", Address2: "", City: "", Mobile: "", Phone: "", Email: "", CountryCode: "", MobileCountryCode: "", State: "", PIN: "" },
        Travellers: checkout.travellers!.map((person) => ({ ID: person.id, PaxID: "", Operation: "0", Title: person.title, FName: person.firstName, LName: person.lastName, Email: contact.email, PMobileNo: "", Age: ageAt(person.dob), DOB: person.dob, Country: "", Gender: person.gender, PTC: person.kind, Nationality: person.nationality || "IN", PassportNo: person.passportNo || "", PLI: person.passportPlace || "", PDOI: person.passportIssue || "", PDOE: person.passportExpiry || "", VisaType: person.visaType || "", EmigrationCheck: person.emigrationCheck === "true", DocumentType: "", ...(person.panNo ? { PANNo: person.panNo } : {}) })),
        PLP: [],
        // Meals/baggage: SSID = SSR ID; seats: SSID = seat SSID. FUID identifies the flight.
        SSR: sentExtras.map((item) => ({ FUID: Number(item.fuid), PaxID: item.paxId, SSID: item.ssid })),
        // FareMaskingEnabledProviders: masking may only be requested for listed
        // providers. The storefront always shows the real fare, so it stays off.
        CrossSell: [], CrossSellAmount: 0, EnableFareMasking: false,
        SSRAmount: sentExtras.reduce((sum, item) => sum + item.charge, 0),
        NetAmount: legNetAmount(leg),
        DeviceID: "", AppVersion: "", AgentTourCode: "", BRulesAccepted: "",
      };
    });
    try {
      const response = await portalFlightFetch("/api/storefront/flights/booking", { method: "POST", body: JSON.stringify({ itineraries }) });
      const payload = await response.json();
      if (!response.ok || !payload.success) { setError({ message: payload.message || "Unable to hold your itinerary", code: payload.code ? String(payload.code) : undefined }); return; }
      const booking = { transactionId: Number(payload.data.transactionId), tui: String(payload.data.tui), totalAmount: Number(payload.data.totalAmount || 0) };
      const next = { ...checkout, booking };
      saveCheckout(next);
      goToPayment(next, booking);
    } catch (reason) {
      setError({ message: reason instanceof Error ? reason.message : "Unable to hold your itinerary" });
    } finally { setSubmitting(false); }
  }

  // Package mode: the held flights go back to the package review, where the
  // package and flights are paid together. Otherwise the normal flight payment page.
  function goToPayment(current: FlightCheckout, booking: NonNullable<FlightCheckout["booking"]>) {
    const draft = current.packageSlug ? readBookingDraft() : null;
    if (current.packageSlug && draft?.slug === current.packageSlug) {
      writeBookingDraft({ ...draft, wantsFlight: true, flight: {
        transactionId: booking.transactionId, tui: booking.tui, amount: booking.totalAmount, checkoutId: current.id,
        journeys: checkoutJourneys(current).map((journey) => ({ label: journey.label, from: journey.segments[0]?.from || "", to: journey.segments.at(-1)?.to || "", departure: journey.segments[0]?.departure || "", airline: journey.segments[0]?.airline || "", airlineCode: journey.segments[0]?.airlineCode || "", flightNo: journey.segments.map((segment) => segment.flightNo).join(" + ") })),
      } });
      router.push(`/booking-review?package=${encodeURIComponent(current.packageSlug)}`);
      return;
    }
    router.push(`/flights/payment?transactionId=${booking.transactionId}&tui=${encodeURIComponent(booking.tui)}&checkout=${encodeURIComponent(current.id)}`);
  }

  if (ready && !checkout) return <main className="min-h-screen bg-[#f4f7fb] px-5 py-16 text-center"><h1 className="text-2xl font-extrabold">This fare has expired</h1><p className="mt-2 text-slate-500">Search again and choose your flights.</p><Button asChild className="mt-6"><Link href="/flights">Search flights</Link></Button></main>;

  // Only the add-on types WebSettings enables for this flight's airline.
  const legFeatures = checkout && flight ? supplierFeatures(checkout.legs[flight.legIndex], checkout.international) : null;
  const activeInfant = travellers.find((person) => person.id === activePax)?.kind === "INF";
  const categories: Array<{ id: Category; label: string; icon: typeof Armchair; count: number }> = ([
    { id: "seat", label: "Seats", icon: Armchair, count: flightSeats.length },
    { id: "meal", label: "Meals", icon: UtensilsCrossed, count: byCategory("meal").length },
    { id: "bag", label: "Baggage", icon: BriefcaseBusiness, count: byCategory("bag").length },
    { id: "other", label: "Other", icon: Sparkles, count: byCategory("other").length },
  ] as Array<{ id: Category; label: string; icon: typeof Armchair; count: number }>).filter((item) => !legFeatures || (item.id === "seat" ? legFeatures.seats : item.id === "meal" ? legFeatures.meals : item.id === "bag" ? legFeatures.baggage : legFeatures.sports || legFeatures.baggageOutFirst || legFeatures.priorityCheckin || legFeatures.fastForward))
    .filter((item) => !activeInfant || (item.id === "bag" && Boolean(legFeatures?.infantBaggage)));
  const category: Category = categories.some((item) => item.id === chosenCategory) ? chosenCategory : categories[0]?.id || "other";

  return <main className="min-h-screen bg-[#f4f7fb] px-4 py-8 text-slate-900 sm:px-5"><div className="mx-auto max-w-6xl">
    <Link href={`/flights/booking?checkout=${encodeURIComponent(checkoutId || "")}`} className="inline-flex items-center gap-2 text-sm font-semibold text-primary"><ArrowLeft className="size-4" />Back to traveller details</Link>
    <CheckoutSteps current={2} />
    <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <section className="min-w-0 rounded-3xl border bg-white p-5 shadow-sm sm:p-6">
        <h1 className="text-2xl font-extrabold">Seats, meals & baggage</h1>
        <p className="mt-1 text-sm text-slate-500">Optional. Choose for each flight and each traveller, or skip to payment.</p>
        <JourneyTabs className="mt-5" active={activeFlight} onChange={(index) => setActiveFlight(index)} tabs={flights.map((tab) => ({ key: tab.key, label: `${tab.journeyLabel}${tab.part}`, from: tab.segment.from, to: tab.segment.to, caption: `${tab.segment.flightNo} · ${dayLabel(tab.segment.departure)} ${clock(tab.segment.departure)}`, done: flightDone(tab) }))} />
        {flight && flights.length === 1 ? <p className="mt-5 flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-sm font-semibold"><Plane className="size-4 text-primary" />{flight.segment.from} → {flight.segment.to} · {flight.segment.flightNo} · {dayLabel(flight.segment.departure)} {clock(flight.segment.departure)}</p> : null}

        <div className="mt-5 flex gap-2 overflow-x-auto border-b pb-3" role="tablist" aria-label="Add-on type">{categories.map((item) => <button key={item.id} type="button" role="tab" aria-selected={category === item.id} onClick={() => setCategory(item.id)} className={cn("flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold", category === item.id ? "border-primary bg-primary/5 text-primary" : "border-slate-200 text-slate-600 hover:bg-slate-50")}><item.icon className="size-4" />{item.label}{!loading ? <span className="rounded-full bg-slate-100 px-1.5 text-[11px] text-slate-500">{item.count}</span> : null}</button>)}</div>

        {travellers.length ? <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Traveller">{travellers.map((person) => { const picked = flight ? extras.filter((item) => item.paxId === person.id && flightKey(item.legIndex, item.fuid) === flight.key) : []; return <button key={person.id} type="button" role="tab" aria-selected={activePax === person.id} onClick={() => setActivePax(person.id)} className={cn("flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm", activePax === person.id ? "border-primary bg-primary text-white" : "border-slate-200 bg-white text-slate-700")}><UserRound className="size-3.5" />{person.firstName || `Traveller ${person.id}`}{picked.length ? <span className={cn("text-xs", activePax === person.id ? "text-white/80" : "text-primary")}>{picked.map((item) => item.category === "seat" ? item.label : item.category).join(", ")}</span> : null}</button>; })}</div> : null}
        {checkout?.travellers?.some((person) => person.kind === "INF") ? <p className="mt-2 text-xs text-slate-500">{infantBaggage ? "Infants travel on an adult\u2019s lap: no seat or meal, extra baggage only." : "Infants travel on an adult\u2019s lap and do not get a seat."}</p> : null}

        <div className="mt-5">
          {loading ? <div className="grid gap-3 sm:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="h-36 animate-pulse rounded-xl bg-slate-100" />)}</div>
            : activeInfant && !categories.length ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">The airline offers no extra baggage for infants on this flight.</p>
            : category === "seat" ? <SeatMap seats={flightSeats} selectedSsid={selected[selectionKey("seat")]?.ssid} takenBy={seatTakenBy} activePax={activePax} currency={currency} onPick={(seat) => choose("seat", { ssid: num(seat.SSID), charge: seatPrice(seat), label: text(seat.SeatNumber), category: "seat" })} />
            : category === "bag" && byCategory("bag").length && byCategory("bag").every((option) => !option.charge) && flights.findIndex((other) => other.journeyKey === flight?.journeyKey) !== flights.indexOf(flight!) ? <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-600">Extra baggage for this connecting journey is bought on its first flight and applies to this flight too.</p>
            : <OptionGrid options={byCategory(category)} currency={currency} category={category} isSelected={(option) => category === "other" ? Boolean(selected[selectionKey(`other:${option.code}`)]) : selected[selectionKey(category)]?.ssid === option.id} onPick={(option) => choose(category === "other" ? `other:${option.code}` : category, { ssid: option.id, charge: option.charge, label: option.description, category })} />}
        </div>
        {notices.length ? <div className="mt-5 space-y-1 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">{notices.map((notice) => <p key={notice}>{notice}</p>)}</div> : null}
      </section>

      <aside className="h-fit space-y-4 rounded-2xl border bg-white p-5 shadow-sm lg:sticky lg:top-5">
        <h2 className="font-bold">Price summary</h2>
        <div className="space-y-2 border-y py-3 text-sm"><div className="flex justify-between"><span>Flight fare</span><b>{checkout ? money(checkoutNetAmount(checkout), currency) : "—"}</b></div>
          {flights.map((tab) => { const items = extras.filter((item) => flightKey(item.legIndex, item.fuid) === tab.key); if (!items.length) return null; return <div key={tab.key} className="rounded-lg bg-slate-50 p-2"><p className="text-xs font-bold text-slate-600">{tab.segment.from} → {tab.segment.to} · {tab.segment.flightNo}</p>{items.map((item) => { const person = travellers.find((traveller) => traveller.id === item.paxId); return <p key={`${item.paxId}-${item.category}-${item.ssid}`} className="mt-1 flex justify-between gap-2 text-xs"><span className="truncate">{person?.firstName || `Traveller ${item.paxId}`}: {item.category === "seat" ? `Seat ${item.label}` : item.label}</span><span className="shrink-0">{item.charge ? money(item.charge, currency) : "Free"}</span></p>; })}</div>; })}
          <div className="flex justify-between"><span>Add-ons</span><b>{money(extrasTotal, currency)}</b></div></div>
        <div className="flex justify-between text-lg font-extrabold"><span>Total</span><span>{checkout ? money(checkoutNetAmount(checkout) + extrasTotal, currency) : "—"}</span></div>
        {error ? <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"><p>{error.message}</p>
          {error.code === "1400" ? <Button size="sm" className="mt-2 w-full" onClick={() => { setAccepted((current) => ({ ...current, baggageChange: true })); void continueToPayment({ baggageChange: true, duplicate: accepted.duplicate }); }}>Accept baggage change & continue</Button> : null}
          {error.code === "6688" ? <Button size="sm" className="mt-2 w-full" onClick={() => { setAccepted((current) => ({ ...current, duplicate: true })); void continueToPayment({ duplicate: true, baggageChange: accepted.baggageChange }); }}>This is a new booking, continue</Button> : null}
          {["1500", "6677"].includes(error.code || "") ? <Button asChild size="sm" variant="outline" className="mt-2 w-full"><Link href="/flights">Search again</Link></Button> : null}
        </div> : null}
        <Button className="h-11 w-full rounded-xl" disabled={submitting || loading || !checkout} onClick={() => void continueToPayment(accepted)}>{submitting ? <><Loader2 className="size-4 animate-spin" />Holding your seats…</> : extras.length ? "Continue to payment" : "Skip & continue to payment"}</Button>
        <p className="text-xs text-slate-500">We confirm the fare and hold your itinerary with the airline before payment.</p>
      </aside>
    </div>
  </div></main>;
}

function OptionGrid({ options, currency, category, isSelected, onPick }: { options: SsrOption[]; currency: string; category: Category; isSelected: (option: SsrOption) => boolean; onPick: (option: SsrOption) => void }) {
  if (!options.length) return <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">{category === "meal" ? "No meals" : category === "bag" ? "No extra baggage" : "No other services"} can be added to this flight.</p>;
  const Icon = category === "meal" ? UtensilsCrossed : category === "bag" ? BriefcaseBusiness : Sparkles;
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{options.map((option) => { const active = isSelected(option); return <button type="button" key={`${option.id}-${option.code}`} onClick={() => onPick(option)} className={cn("flex items-start gap-3 rounded-2xl border p-4 text-left transition", active ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-slate-200 hover:border-primary/40")}><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="size-5" /></span><span className="min-w-0 flex-1"><b className="block leading-tight">{option.description}</b><span className="mt-1 block text-xs text-slate-500">{option.code}</span><span className="mt-2 block font-extrabold">{option.charge ? money(option.charge, currency) : "Free"}</span></span>{active ? <Check className="size-5 text-primary" /> : null}</button>; })}</div>;
}

/**
 * Seat map built from SeatLayout grid coordinates: XValue is the column
 * position (gaps are aisles) and YValue the row position.
 */
function SeatMap({ seats, selectedSsid, takenBy, activePax, currency, onPick }: { seats: Json[]; selectedSsid?: number; takenBy: (ssid: number) => Selection | undefined; activePax: number; currency: string; onPick: (seat: Json) => void }) {
  const grid = useMemo(() => {
    const xs = [...new Set(seats.map((seat) => num(seat.XValue)))].sort((a, b) => a - b);
    const ys = [...new Set(seats.map((seat) => num(seat.YValue)))].sort((a, b) => a - b);
    const step = xs.slice(1).reduce((min, x, index) => Math.min(min, x - xs[index]), Infinity);
    const unit = Number.isFinite(step) && step > 0 ? step : 1;
    const columns = xs.length ? Math.round((xs[xs.length - 1] - xs[0]) / unit) + 1 : 0;
    const used = new Set(xs.map((x) => Math.round((x - xs[0]) / unit)));
    const rows = ys.map((y) => { const rowSeats = seats.filter((seat) => num(seat.YValue) === y); const cells: Array<Json | null> = Array.from({ length: columns }, () => null); rowSeats.forEach((seat) => { cells[Math.round((num(seat.XValue) - xs[0]) / unit)] = seat; }); return { y, label: text(rowSeats[0]?.SeatNumber).replace(/[A-Za-z]/g, ""), cells }; });
    const letters = Array.from({ length: columns }, (_, column) => text(rows.find((row) => row.cells[column])?.cells[column]?.SeatNumber).replace(/\d/g, ""));
    return { columns, used, rows, letters };
  }, [seats]);
  const prices = [...new Set(seats.filter(seatOpen).map(seatPrice))].sort((a, b) => a - b);
  if (!seats.length) return <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">The airline does not offer seat selection for this flight. A seat is assigned free at check-in.</p>;
  const template = Array.from({ length: grid.columns }, (_, column) => grid.used.has(column) ? "minmax(28px,40px)" : "14px").join(" ");
  return <div>
    <div className="mb-4 flex flex-wrap gap-3 text-xs font-medium"><span><i className="mr-1 inline-block size-3 rounded border border-emerald-400 bg-white align-middle" />Free</span><span><i className="mr-1 inline-block size-3 rounded border border-amber-400 bg-white align-middle" />Paid {prices.filter(Boolean).length ? `(${money(prices.filter(Boolean)[0], currency)}${prices.length > 1 ? ` – ${money(prices[prices.length - 1], currency)}` : ""})` : ""}</span><span><i className="mr-1 inline-block size-3 rounded bg-slate-300 align-middle" />Not available</span><span><i className="mr-1 inline-block size-3 rounded bg-primary align-middle" />Selected</span><span><i className="mr-1 inline-block size-3 rounded bg-sky-200 align-middle" />Another traveller</span></div>
    <div className="max-h-[60vh] overflow-auto rounded-t-[4rem] border-x-8 border-t-8 border-slate-100 bg-[linear-gradient(180deg,#eef6ff,white_25%)] px-3 pb-8 pt-10 sm:px-8">
      <div className="mx-auto w-fit">
        <div className="grid items-center gap-1.5 pb-2" style={{ gridTemplateColumns: `24px ${template}` }}><span />{grid.letters.map((letter, column) => <span key={column} className="text-center text-xs font-bold text-slate-400">{grid.used.has(column) ? letter : ""}</span>)}</div>
        <div className="space-y-1.5">{grid.rows.map((row) => <div key={row.y} className="grid items-center gap-1.5" style={{ gridTemplateColumns: `24px ${template}` }}>
          <span className="text-right text-xs font-semibold text-slate-400">{row.label}</span>
          {row.cells.map((seat, column) => {
            if (!seat) return <span key={column} aria-hidden="true" />;
            const ssid = num(seat.SSID);
            const owner = takenBy(ssid);
            const mine = selectedSsid === ssid;
            const other = owner && owner.paxId !== activePax;
            const open = seatOpen(seat) && !other;
            const price = seatPrice(seat);
            const info = [text(seat.SeatNumber), text(seat.SeatInfo), price ? money(price, currency) : "Free", !seatOpen(seat) ? text(seat.SeatStatus) || "Unavailable" : ""].filter(Boolean).join(" · ");
            return <button key={`${ssid}-${column}`} type="button" disabled={!open && !mine} title={info} aria-label={info} onClick={() => onPick(seat)} className={cn("aspect-square w-full rounded-md border-2 text-[10px] font-extrabold transition sm:text-[11px]", mine ? "border-primary bg-primary text-white shadow" : other ? "cursor-not-allowed border-sky-200 bg-sky-200 text-sky-700" : !seatOpen(seat) ? "cursor-not-allowed border-slate-200 bg-slate-300 text-slate-500" : price ? "border-amber-400 bg-white text-slate-800 hover:border-primary" : "border-emerald-400 bg-white text-slate-800 hover:border-primary")}>{text(seat.SeatNumber).replace(/\d/g, "")}</button>;
          })}
        </div>)}</div>
      </div>
      <p className="mt-6 text-center text-xs font-semibold text-slate-400">Back of aircraft</p>
    </div>
  </div>;
}
