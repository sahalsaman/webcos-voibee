"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, CalendarClock, CheckCircle2, Loader2, Plane, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AirlineLogo } from "@/components/flight/airline-logo";
import { sessionFetch } from "@/lib/portal-api-client";
import { formatINR } from "@/lib/utils";

type Journey = { from: string; to: string; departure: string; arrival: string; airline: string; provider: string; flightNos: string[] };
type Context = { transactionId: number; tui: string; canReissue: boolean; reason: string; journeys: Journey[]; pax: { ADT: number; CHD: number; INF: number }; cabin: string; fullReissueOnly?: boolean };
type Json = Record<string, unknown>;

const clock = (value: string) => (value ? new Date(value.slice(0, 19)).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }) : "");
const day = (value: string) => (value ? new Date(value.slice(0, 19)).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "");
const todayKey = () => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

async function post(path: string, body: unknown) {
  const response = await sessionFetch(path, { method: "POST", body: JSON.stringify(body) });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) throw new Error(payload?.message || "The airline system did not respond. Please try again.");
  return payload.data as Json;
}

/**
 * Online reissue (date change). Benzy flow: ExpressSearch and SmartPricer carry
 * RefID = the original TransactionID; the rest is a normal booking — GetSPricer,
 * CreateItinerary with the original passengers, payment, StartPay.
 * Benzy support: when RetrieveBooking has no Journeywise flag, only a FULL
 * reissue is possible, so a round trip changes both journeys together.
 */
function ReissueFlow() {
  const router = useRouter();
  const query = useSearchParams();
  const transactionId = Number(query.get("transactionId"));
  const refTui = query.get("tui") || "";
  const [context, setContext] = useState<Context | null>(null);
  const [loadError, setLoadError] = useState("");
  const [journeyIndex, setJourneyIndex] = useState(0);
  const [dates, setDates] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<{ tui: string; trips: Json[][] } | null>(null);
  const [picked, setPicked] = useState<Record<number, Json>>({});
  const [error, setError] = useState("");
  const [pricing, setPricing] = useState(false);
  const [priced, setPriced] = useState<{ tui: string; net: number } | null>(null);
  const [booking, setBooking] = useState(false);

  useEffect(() => {
    let active = true;
    sessionFetch(`/api/storefront/flights/reissue?transactionId=${transactionId}&tui=${encodeURIComponent(refTui)}`)
      .then((response) => response.json())
      .then((payload) => { if (!active) return; if (payload?.success) setContext(payload.data); else setLoadError(payload?.message || "Booking not found"); })
      .catch(() => { if (active) setLoadError("Could not load your booking"); });
    return () => { active = false; };
  }, [transactionId, refTui]);

  // Full reissue: every journey changes together (a round trip = onward + return).
  const full = Boolean(context?.fullReissueOnly);
  const legs = useMemo(() => (context ? (full ? context.journeys : [context.journeys[journeyIndex]].filter(Boolean)) : []), [context, full, journeyIndex]);
  const roundTrip = full && legs.length === 2 && legs[1].from === legs[0].to && legs[1].to === legs[0].from;
  const tripFlights = (tripIndex: number) => (results?.trips[tripIndex] || []).filter((flight) => !legs[tripIndex]?.airline || String(flight.VAC || "") === legs[tripIndex].airline).sort((a, b) => Number(a.NetFare || 0) - Number(b.NetFare || 0));

  function reset() { setResults(null); setPicked({}); setPriced(null); setError(""); }

  async function search(event: React.FormEvent) {
    event.preventDefault();
    if (!context || !legs.length || legs.some((_, index) => !dates[index])) return;
    if (full && !roundTrip) { setError("This booking can only be changed as a whole. Please contact the agency to change it."); return; }
    if (roundTrip && dates[1] < dates[0]) { setError("The return date must be on or after the onward date."); return; }
    setSearching(true); reset();
    try {
      const data = await post("/api/storefront/flights/search", {
        FareType: roundTrip ? "RT" : "ON", ADT: context.pax.ADT, CHD: context.pax.CHD, INF: context.pax.INF, Cabin: context.cabin || "E", Source: roundTrip ? "LV" : "CF", Mode: "AS",
        RefID: context.transactionId,
        Trips: [{ From: legs[0].from, To: legs[0].to, OnwardDate: dates[0], ReturnDate: roundTrip ? dates[1] : "", TUI: "" }],
        Parameters: { Airlines: legs[0].airline, GroupType: "", Refundable: "", IsDirect: false, IsStudentFare: false, IsNearbyAirport: false, IsExtendedSearch: "false" },
      });
      const tui = String(data.TUI || "");
      // Benzy certification: WebSettings right after ExpressSearch with the search TUI.
      if (tui) void post("/api/storefront/flights/web-settings", { TUI: tui }).catch(() => undefined);
      const trips = (Array.isArray(data.Trips) ? data.Trips as Json[] : []).map((trip) => (Array.isArray(trip.Journey) ? trip.Journey as Json[] : []));
      setResults({ tui, trips: roundTrip ? trips.slice(0, 2) : [trips.flat()] });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Search failed");
    } finally {
      setSearching(false);
    }
  }

  async function choose(tripIndex: number, flight: Json) {
    if (!results || !context) return;
    const next = { ...picked, [tripIndex]: flight };
    setPicked(next); setPriced(null); setError("");
    if (Object.keys(next).length < results.trips.length) return;
    setPricing(true);
    try {
      const smart = await post("/api/storefront/flights/smart-pricer", {
        Trips: results.trips.map((_, index) => ({ Amount: Number(next[index].NetFare || 0), Index: String(next[index].Index || ""), OrderID: index + 1, TUI: results.tui })),
        Mode: "SS", Options: "A", Source: "SF", TripType: roundTrip ? "RT" : "ON", RefID: context.transactionId,
      });
      const live = await post("/api/storefront/flights/get-s-pricer", { TUI: String(smart.TUI || "") });
      setPriced({ tui: String(live.TUI || smart.TUI || ""), net: Number(live.NetAmount || smart.NetAmount || 0) });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not price this flight");
    } finally {
      setPricing(false);
    }
  }

  async function confirm() {
    if (!priced || !context) return;
    setBooking(true); setError("");
    try {
      const created = await post("/api/storefront/flights/reissue", { refTransactionId: context.transactionId, refTui: refTui || context.tui, tui: priced.tui, netAmount: priced.net });
      router.push(`/flights/payment?transactionId=${created.transactionId}&tui=${encodeURIComponent(String(created.tui))}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not change the flight");
      setBooking(false);
    }
  }

  if (loadError) return <Card><CardContent className="p-6 text-center"><p className="font-semibold">{loadError}</p><Button asChild variant="outline" className="mt-4"><Link href="/traveler/bookings">My Bookings</Link></Button></CardContent></Card>;
  if (!context) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Loading your booking…</p>;
  if (!context.canReissue) return <Card><CardContent className="p-6"><p className="font-semibold">Date change is not available</p><p className="mt-1 text-sm text-muted-foreground">{context.reason}</p></CardContent></Card>;

  const journeyCard = (item: Journey) => (
    <span className="flex min-w-0 flex-1 items-center gap-3"><AirlineLogo code={item.airline} name={item.airline} className="size-10 rounded-lg" /><span className="min-w-0"><span className="block font-bold">{item.from} → {item.to}</span><span className="block text-xs text-muted-foreground">{day(item.departure)} · {clock(item.departure)} · {item.flightNos.join(" + ")}</span></span></span>
  );

  return (
    <div className="space-y-5">
      <form onSubmit={search} className="space-y-4 rounded-3xl border bg-white p-5 shadow-sm">
        {full ? (
          <div className="space-y-3">
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">The airline changes this booking only as a whole: choose new dates for {legs.length === 2 ? "both journeys" : "every journey"}.</p>
            {legs.map((item, index) => (
              <div key={`${item.from}-${index}`} className="flex flex-wrap items-center gap-3 rounded-2xl border p-3">
                {journeyCard(item)}
                <label className="text-sm font-semibold">{index === 0 ? "New onward date" : "New return date"}<input type="date" required min={index === 0 ? todayKey() : dates[0] || todayKey()} value={dates[index] || ""} onChange={(event) => { const next = [...dates]; next[index] = event.target.value; setDates(next); reset(); }} className="mt-1 block h-11 rounded-xl border px-3 font-normal" /></label>
              </div>
            ))}
          </div>
        ) : (
          <>
            <div>
              <p className="text-sm font-semibold text-slate-500">Which flight do you want to change?</p>
              <div className="mt-2 grid gap-2">
                {context.journeys.map((item, index) => (
                  <label key={`${item.from}-${index}`} className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-3 ${index === journeyIndex ? "border-primary bg-primary/5" : ""}`}>
                    <input type="radio" name="journey" checked={index === journeyIndex} onChange={() => { setJourneyIndex(index); reset(); }} className="accent-primary" />
                    {journeyCard(item)}
                  </label>
                ))}
              </div>
            </div>
            <label className="block text-sm font-semibold">New travel date<input type="date" required min={todayKey()} value={dates[0] || ""} onChange={(event) => { setDates([event.target.value]); reset(); }} className="mt-1 h-12 w-full rounded-xl border px-3 font-normal" /></label>
          </>
        )}
        <Button type="submit" className="h-12 w-full" disabled={searching || legs.some((_, index) => !dates[index])}>{searching ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}Search flights</Button>
        <p className="text-xs text-muted-foreground">Same passengers, same airline. The airline&apos;s date-change charges and any fare difference are added to the new fare.</p>
      </form>

      {error ? <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}

      {results ? results.trips.map((_, tripIndex) => {
        const flights = tripFlights(tripIndex);
        return (
          <section key={tripIndex} className="space-y-3">
            <h2 className="text-lg font-bold">{results.trips.length > 1 ? (tripIndex === 0 ? "Onward · " : "Return · ") : ""}{flights.length ? `${flights.length} flight${flights.length === 1 ? "" : "s"} on ${day(`${dates[tripIndex]}T12:00:00`)}` : "No flights on this date"}</h2>
            {flights.map((flight) => {
              const key = String(flight.Index || "");
              const chosen = picked[tripIndex] === flight;
              return (
                <Card key={key} className={chosen ? "border-primary" : ""}><CardContent className="flex items-center gap-3 p-4">
                  <AirlineLogo code={String(flight.VAC || "")} name={String(flight.AirlineName || "")} className="size-11 rounded-lg" />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{clock(String(flight.DepartureTime || ""))} → {clock(String(flight.ArrivalTime || ""))}</p>
                    <p className="text-xs text-muted-foreground">{String(flight.VAC || "")} {String(flight.FlightNo || "").trim()} · {Number(flight.Stops || 0) ? `${flight.Stops} stop` : "Non stop"} · {String(flight.Duration || "").trim()}</p>
                  </div>
                  <Button type="button" variant={chosen ? "default" : "outline"} size="sm" disabled={pricing} onClick={() => void choose(tripIndex, flight)}>{chosen ? <CheckCircle2 className="size-4" /> : null}{chosen ? "Selected" : "Select"}</Button>
                </CardContent></Card>
              );
            })}
          </section>
        );
      }) : null}

      {pricing ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Checking the new fare with the airline…</p> : null}
      {priced ? (
        <div className="sticky bottom-24 z-20 rounded-2xl bg-slate-950 p-4 text-white shadow-2xl md:bottom-4">
          <div className="flex items-center justify-between gap-3">
            <div><p className="text-xs text-white/70">Amount to pay for the new {results && results.trips.length > 1 ? "flights" : "flight"}</p><p className="text-xl font-extrabold">{formatINR(priced.net)}</p></div>
            <Button type="button" className="bg-white text-slate-950 hover:bg-secondary" disabled={booking} onClick={() => void confirm()}>{booking ? <Loader2 className="size-4 animate-spin" /> : null}Confirm & pay<ArrowRight className="size-4" /></Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function ReissuePage() {
  return (
    <main className="min-h-screen bg-[#f4f7fb] px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-2xl space-y-5">
        <Link href="/traveler/bookings" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />My Bookings</Link>
        <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary"><CalendarClock className="size-6" /></span><div><h1 className="text-2xl font-extrabold">Change travel date</h1><p className="text-sm text-muted-foreground">Pick a new date for your flight with the same airline.</p></div></div>
        <Suspense fallback={<p className="flex items-center gap-2 text-sm text-muted-foreground"><Plane className="size-4" />Loading…</p>}><ReissueFlow /></Suspense>
      </div>
    </main>
  );
}
