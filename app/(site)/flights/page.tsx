"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { airportForPlace, BOOKING_DRAFT_KEY, packagePax } from "@/lib/package-flight";
import type { BookingDraft } from "@/components/booking/booking-box";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Clock3, Filter, Plane, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { portalFlightFetch } from "@/lib/portal-api-client";
import { JourneyDetails, JourneyTabs, journeyTabs } from "@/components/flight/journey-tabs";
import { checkoutCurrency, checkoutJourneys, checkoutNetAmount, money, pickWebSettings, saveCheckout, storeSession, type CheckoutLeg, type FlightCheckout, type WebSettings } from "@/lib/flight-checkout";

type Airport = { code: string; city: string; name: string; country?: string };
type Flight = Record<string, unknown>;
type Filters = { search: string; nonStop: boolean; refundable: boolean; airlines: string[]; maxFare: number };

const val = (flight: Flight, ...keys: string[]) => keys.map((key) => flight[key]).find((item) => item !== undefined && item !== null && item !== "");
// SmartPricer must receive the itinerary NetFare from the search response.
const netFare = (flight: Flight) => [flight.NetFare, flight.GrossFare, flight.TotalFare, flight.Price].map(Number).find((amount) => Number.isFinite(amount) && amount > 0) || 0;
const fare = (flight: Flight) => [flight.GrossFare, flight.TotalFare, flight.NetFare, flight.Price].map(Number).find((amount) => Number.isFinite(amount) && amount > 0) || 0;
const carrier = (flight: Flight) => String(val(flight, "AirlineName", "Airline", "Provider") || "Flight").split("|")[0];
const airlineCode = (flight: Flight) => String(val(flight, "OAC", "VAC", "MAC", "Provider") || "").split("|")[0].trim().toUpperCase();
const time = (value: unknown) => typeof value === "string" && value.includes("T") ? new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }).format(new Date(value)) : String(value || "—");
const dateLabel = (value: string) => new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short" }).format(new Date(`${value}T12:00:00`));
const getFlights = (value: unknown): Flight[] => !value || typeof value !== "object" ? [] : Array.isArray(value) ? value.flatMap(getFlights) : ["FlightNo", "AirlineName", "DepartureTime", "GrossFare", "NetFare"].some((key) => key in (value as Flight)) ? [value as Flight] : Object.entries(value as Flight).filter(([key]) => !["TUI", "Code", "Msg", "success"].includes(key)).flatMap(([, item]) => getFlights(item));
// Benzy Round Trip Special (FareType "RS"): GetExpSearch returns Trips[0] = onward
// and Trips[1] = return itineraries, and an onward + return pair is bookable only
// when both have the same ReturnIdentifier (> 0), the same VAC and the same Provider.
const returnIdentifier = (flight: Flight) => Number(val(flight, "ReturnIdentifier") || 0);
const specialFareMatch = (onward: Flight, back: Flight) => returnIdentifier(onward) > 0 && returnIdentifier(onward) === returnIdentifier(back) && String(val(onward, "VAC") || "") === String(val(back, "VAC") || "") && String(val(onward, "Provider") || "") === String(val(back, "Provider") || "");
const specialFarePairs = (data: unknown) => { const trips = data && typeof data === "object" && Array.isArray((data as Flight).Trips) ? (data as Flight).Trips as unknown[] : []; const onward = getFlights(trips[0]); const back = getFlights(trips[1]); return onward.some((item) => back.some((other) => specialFareMatch(item, other))); };

const emptyFilters: Filters = { search: "", nonStop: false, refundable: false, airlines: [], maxFare: 0 };
const flightId = (flight?: Flight) => flight ? `${String(val(flight, "Index") || "")}|${String(val(flight, "From") || "")}|${String(val(flight, "FlightNo") || "")}` : "";
type SavedSelection = { multi?: Record<string, string>; onward?: string; returning?: string };
const selectionKey = (tui: string) => `voibee-flight-selection:${tui}`;

// Selections survive "back" from the booking page: they are saved per search
// TUI as flight ids and mapped back onto the restored result objects.
function readSavedSelections(tui: string, restoredResult: unknown) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(selectionKey(tui)) || "null") as SavedSelection | null;
    if (!saved) return null;
    const trips = Array.isArray((restoredResult as Flight | null)?.Trips) && (restoredResult as Flight).MultiCity ? (restoredResult as Flight).Trips as unknown[] : [];
    const multi: Record<number, Flight> = {};
    if (saved.multi && trips.length) Object.entries(saved.multi).forEach(([leg, id]) => { const match = getFlights(trips[Number(leg)]).find((item) => flightId(item) === id); if (match) multi[Number(leg)] = match; });
    const all = getFlights(restoredResult);
    return { multi, round: { onward: all.find((item) => flightId(item) === saved.onward), returning: all.find((item) => flightId(item) === saved.returning) } };
  } catch { return null; }
}

function AirlineLogo({ flight }: { flight: Flight }) {
  const code = airlineCode(flight);
  return <span className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-md bg-white "><img src={`https://images.kiwi.com/airlines/64/${code}.png`} alt={`${carrier(flight)} logo`} className="z-10 size-8 object-contain" onError={(event) => { event.currentTarget.style.display = "none"; }} /><Plane className="absolute size-4 text-primary" /></span>;
}

// The search fare (GrossFare) is the total for every traveller in the search.
function FlightCard({ flight, currency, onView, actionLabel = "View price", compact = false, travellers = 1 }: { flight: Flight; currency: string; onView: () => void; actionLabel?: string; compact?: boolean; travellers?: number }) {
  const stops = Number(val(flight, "Stops", "Hops") || 0);
  return <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className={`grid gap-5 ${compact ? "2xl:grid-cols-[.9fr_1.4fr_.75fr]" : "lg:grid-cols-[1fr_1.7fr_.85fr]"}`}><div className="flex gap-3"><AirlineLogo flight={flight} /><div><b>{carrier(flight)}</b><p className="text-xs text-slate-500">{String(val(flight, "FlightNo") || "")}</p><span className="mt-3 inline-block rounded-full bg-slate-100 px-2 py-1 text-[11px]">{String(val(flight, "Refundable") || "").toUpperCase() === "Y" ? "Refundable" : "Non-refundable"}</span></div></div><div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3"><div><b className="text-xl">{time(val(flight, "DepartureTime"))}</b><p className="text-sm text-slate-500">{String(val(flight, "From") || "")}</p></div><div className="min-w-28 text-center text-xs text-slate-500"><span className="flex justify-center gap-1"><Clock3 className="size-3.5" />{String(val(flight, "Duration") || "—")}</span><div className="my-2 flex items-center"><span className="h-px flex-1 bg-primary/30" /><Plane className="mx-1 size-3 -rotate-45 text-primary" /><span className="h-px flex-1 bg-primary/30" /></div>{stops ? `${stops} stop` : "Non stop"}</div><div className="text-right"><b className="text-xl">{time(val(flight, "ArrivalTime"))}</b><p className="text-sm text-slate-500">{String(val(flight, "To") || "")}</p></div></div><div className="flex items-center justify-between border-t pt-4 lg:block lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0"><div>{fare(flight) > 0 ? <><p className="text-xs text-slate-500">{travellers > 1 ? `total for ${travellers} travellers` : "per traveller"}</p><b className="text-2xl">{currency} {fare(flight).toLocaleString("en-IN")}</b></> : <><p className="text-xs text-slate-500">Round trip special</p><b className="text-base text-emerald-700">Included in onward fare</b></>}</div><Button className="mt-0 rounded-xl lg:mt-4" onClick={onView}>{actionLabel}</Button></div></div></article>;
}

function RoundTripColumn({ title, flights, currency, selected, actionLabel, onSelect, travellers = 1 }: { title: string; flights: Flight[]; currency: string; selected?: Flight; actionLabel: string; onSelect: (flight: Flight) => void; travellers?: number }) {
  return <div className="min-w-0"><div className="mb-3 flex items-center justify-between gap-3"><h3 className="font-extrabold text-primary">{title}</h3><span className="shrink-0 text-xs text-slate-500">Choose one flight</span></div><div className="space-y-3">{flights.length ? flights.map((flight, index) => <FlightCard key={`${String(val(flight, "Index", "FlightNo"))}-${index}`} compact travellers={travellers} flight={flight} currency={currency} actionLabel={selected === flight ? "Selected" : actionLabel} onView={() => onSelect(flight)} />) : <p className="rounded-xl border border-dashed bg-white p-5 text-sm text-slate-500">No flights are available for this direction.</p>}</div></div>;
}

function FilterPanel({ filters, setFilters, flights, onClose }: { filters: Filters; setFilters: React.Dispatch<React.SetStateAction<Filters>>; flights: Flight[]; onClose?: () => void }) {
  const airlines = Array.from(new Set(flights.map(carrier))).filter(Boolean).sort();
  const highestFare = Math.max(...flights.map(fare), 0);
  const update = <K extends keyof Filters>(key: K, value: Filters[K]) => setFilters((current) => ({ ...current, [key]: value }));
  const toggleAirline = (name: string) => update("airlines", filters.airlines.includes(name) ? filters.airlines.filter((item) => item !== name) : [...filters.airlines, name]);

  return <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><div><h2 className="font-extrabold">Filters</h2><p className="text-xs text-slate-500">Refine your flight results</p></div>{onClose ? <button onClick={onClose} className="rounded-full p-2 hover:bg-slate-100" aria-label="Close filters"><X className="size-4" /></button> : null}</div><div className="mt-4 space-y-5"><div><label className="text-xs font-bold uppercase tracking-wide text-slate-600">Search airline</label><Input value={filters.search} onChange={(event) => update("search", event.target.value)} placeholder="Type airline name" className="mt-2 h-9 text-sm" /></div><div className="border-t pt-4"><p className="text-sm font-bold">Popular filters</p><label className="mt-3 flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={filters.nonStop} onChange={(event) => update("nonStop", event.target.checked)} className="size-4 accent-primary" />Non stop</label><label className="mt-3 flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={filters.refundable} onChange={(event) => update("refundable", event.target.checked)} className="size-4 accent-primary" />Refundable fares</label></div><div className="border-t pt-4"><p className="text-sm font-bold">Airlines</p><div className="mt-3 max-h-48 space-y-2 overflow-auto pr-1">{airlines.length ? airlines.map((name) => <label key={name} className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={filters.airlines.includes(name)} onChange={() => toggleAirline(name)} className="size-4 accent-primary" />{name}</label>) : <p className="text-xs text-slate-500">Airlines appear once results load.</p>}</div></div><div className="border-t pt-4"><div className="flex justify-between text-sm font-bold"><span>Flight price</span><span className="text-primary">{filters.maxFare ? `Up to ₹${filters.maxFare.toLocaleString("en-IN")}` : "Any price"}</span></div><input aria-label="Maximum flight price" type="range" min="0" max={highestFare || 1} step={500} value={filters.maxFare || highestFare || 1} onChange={(event) => update("maxFare", Number(event.target.value) === highestFare ? 0 : Number(event.target.value))} className="mt-3 w-full accent-primary" /><div className="flex justify-between text-[11px] text-slate-500"><span>₹0</span><span>₹{highestFare.toLocaleString("en-IN")}</span></div></div><Button type="button" variant="outline" className="w-full" onClick={() => setFilters({ search: "", nonStop: false, refundable: false, airlines: [], maxFare: 0 })}>Clear filters</Button></div></aside>;
}

function Loading() { return <section className="mx-auto max-w-7xl px-5 py-8"><p className="font-semibold text-primary">Searching the best available fares…</p><div className="mt-5 space-y-3">{Array.from({ length: 5 }).map((_, index) => <div key={index} className="h-36 animate-pulse rounded-2xl border bg-white p-5"><div className="h-5 w-36 rounded bg-slate-200" /><div className="mt-7 h-7 rounded bg-slate-100" /></div>)}</div></section>; }
function EmptyResults({ onReset, initial = false }: { onReset: () => void; initial?: boolean }) { return <section className="mx-auto flex max-w-7xl flex-col items-center px-5 py-9 text-center sm:py-16"><div className="relative grid size-24 place-items-center rounded-full bg-primary/5 sm:size-40"><span className="absolute -top-2 right-0 size-7 rounded-full bg-white shadow-sm sm:size-11" /><span className="absolute bottom-4 -left-3 size-5 rounded-full bg-white shadow-sm sm:size-7" /><Plane className="size-10 -rotate-12 text-primary sm:size-16" /></div><h2 className="mt-5 text-xl font-extrabold sm:mt-7 sm:text-2xl">{initial ? "Where would you like to fly?" : "No flights found"}</h2><p className="mt-2 max-w-md text-slate-500">{initial ? "Select your departure airport, destination, and travel date above to find available flights." : "We could not find a flight for this search. Try another date, airport, or clear your filters to see more options."}</p><Button className="mt-6 rounded-xl" onClick={onReset}><Search className="size-4" />{initial ? "Start flight search" : "Modify search"}</Button></section>; }

export default function FlightsPage() {
  const router = useRouter();
  const [form, setForm] = useState({ origin: "", destination: "", departureDate: "" });
  const [tripType, setTripType] = useState<"one-way" | "round-trip" | "multi-city">("one-way");
  const [returnDate, setReturnDate] = useState("");
  const [multiCityLegs, setMultiCityLegs] = useState([{ origin: "", destination: "", departureDate: "" }, { origin: "", destination: "", departureDate: "" }]);
  const [travellerPicker, setTravellerPicker] = useState(false);
  const [passengerState, setPassengers] = useState({ adults: 1, children: 0, infants: 0, cabin: "E" });
  const [airports, setAirports] = useState<Airport[]>([]);
  // Package mode (?package=<slug>): flights for a package booking — dates and
  // travellers come from the package draft; payment happens on the package review.
  const storedPackage = useSyncExternalStore(
    () => () => undefined,
    () => { const slug = new URLSearchParams(window.location.search).get("package"); return slug ? `${slug}\n${sessionStorage.getItem(BOOKING_DRAFT_KEY) || ""}` : null; },
    () => null,
  );
  const packageDraft = useMemo(() => {
    if (!storedPackage) return null;
    const [slug, raw] = [storedPackage.slice(0, storedPackage.indexOf("\n")), storedPackage.slice(storedPackage.indexOf("\n") + 1)];
    try { const draft = JSON.parse(raw) as BookingDraft; return draft.slug === slug ? draft : null; } catch { return null; }
  }, [storedPackage]);
  // Package mode: travellers are fixed by the package booking.
  const passengers = packageDraft ? { ...passengerState, ...packagePax(packageDraft) } : passengerState;
  const packageDraftRef = useRef<BookingDraft | null>(null);
  useEffect(() => { packageDraftRef.current = packageDraft; }, [packageDraft]);
  const [focus, setFocus] = useState<string | null>(null);
  const [result, setResult] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<Filters>({ search: "", nonStop: false, refundable: false, airlines: [], maxFare: 0 });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [fareOpen, setFareOpen] = useState(false);
  const [fareJourneyTab, setFareJourneyTab] = useState(0);
  const [priceLoading, setPriceLoading] = useState(false);
  const [priceError, setPriceError] = useState("");
  const [checkout, setCheckout] = useState<FlightCheckout | null>(null);
  const [roundSelection, setRoundSelection] = useState<{ onward?: Flight; returning?: Flight }>({});
  // "RS" = Round Trip Special (pairs must match); "RT" = normal round trip, used only when a route has no special-fare pairs.
  const [roundFareType, setRoundFareType] = useState<"RS" | "RT">("RS");
  const [mobileRoundTab, setMobileRoundTab] = useState<"onward" | "return">("onward");
  const [activeMultiLeg, setActiveMultiLeg] = useState(0);
  const [multiSelections, setMultiSelections] = useState<Record<number, Flight>>({});
  const [refreshingMultiLeg, setRefreshingMultiLeg] = useState<number | null>(null);
  const restored = useRef(false);
  const retriedMultiLegs = useRef(new Set<number>());

  // A TUI URL is a restored search. Set its loading state before the browser paints,
  // so the initial empty-search illustration never flashes during navigation.
  useLayoutEffect(() => {
    const tui = new URLSearchParams(window.location.search).get("tui");
    if (!tui) return;

    setLoading(true);
    const cached = sessionStorage.getItem(`voibee-flight:${tui}`);
    if (!cached) return;

    try {
      const saved = JSON.parse(cached) as { result: unknown; form?: typeof form; tripType?: "one-way" | "round-trip" | "multi-city"; returnDate?: string; multiCityLegs?: typeof multiCityLegs; roundFareType?: "RS" | "RT" };
      setResult(saved.result);
      setRoundFareType(saved.roundFareType === "RT" ? "RT" : "RS");
      const selections = readSavedSelections(tui, saved.result);
      if (selections) { setMultiSelections(selections.multi); setRoundSelection(selections.round); }
      if (saved.form) setForm(saved.form);
      if (saved.tripType && new URLSearchParams(window.location.search).get("tripType") !== "multi-city") setTripType(saved.tripType);
      if (saved.returnDate) setReturnDate(saved.returnDate);
      if (saved.multiCityLegs?.length) setMultiCityLegs(saved.multiCityLegs);
    } catch {
      sessionStorage.removeItem(`voibee-flight:${tui}`);
    } finally {
      setLoading(false);
    }
  }, []);

  // Package mode: once the airport list is in, fill "to" from the package
  // destination (or country) and "from" from the departure city.
  const receiveAirports = (list: Airport[]) => {
    setAirports(list);
    const draft = packageDraftRef.current;
    if (!draft) return;
    setForm((current) => ({
      ...current,
      // Fly into the package pickup airport (set by the agency), else the best match for the destination.
      destination: current.destination || draft.pickupAirport || airportForPlace(list, draft.destination)?.code || airportForPlace(list, draft.country)?.code || "",
      // From: the city the traveller chose in the booking form.
      // The package "From" is free text now; only a 3-letter airport code can prefill the search.
      origin: current.origin || (/^[A-Z]{3}$/.test(draft.fromAirport ?? "") ? draft.fromAirport! : ""),
    }));
  };
  useEffect(() => { portalFlightFetch("/api/storefront/flights/airports").then((response) => response.json()).then((payload) => { const raw = String(payload?.data?.text || ""); let source: unknown = raw; try { source = JSON.parse(raw); } catch { /* csv source */ } const records = Array.isArray((source as { Airports?: unknown[] })?.Airports) ? (source as { Airports: Flight[] }).Airports : raw.split(/\r?\n/).map((line) => ({ Code: line.match(/\b[A-Z]{3}\b/)?.[0], Name: line })); receiveAirports(records.map((item) => { const record = item as Flight; const code = String(record.Code || "").toUpperCase(); const city = String(record.CityName || record.City || record.Name || code); const name = String(record.AirportName || record.Name || city); const country = record.Country ? String(record.Country) : undefined; return /^[A-Z]{3}$/.test(code) ? { code, city, name, ...(country ? { country } : {}) } as Airport : null; }).filter((item): item is Airport => Boolean(item))); }).catch(() => undefined); }, []);
  useEffect(() => { if (tripType !== "multi-city" || !multiCityLegs[0]) return; const first = multiCityLegs[0]; setForm((current) => current.origin === first.origin && current.destination === first.destination && current.departureDate === first.departureDate ? current : { origin: first.origin, destination: first.destination, departureDate: first.departureDate }); }, [tripType, multiCityLegs]);
  // A domestic multi-city search is composed from independent one-way supplier
  // searches. GetExpSearch only knows the first supplier TUI, so it cannot
  // rebuild the complete result after a refresh. Recreate it from the legs
  // serialized in the URL when the short-lived session cache is unavailable.
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    if (query.get("tripType") !== "multi-city" || !query.get("tui") || restored.current) return;
    try {
      const legs = JSON.parse(query.get("legs") || "[]") as Array<{ origin: string; destination: string; departureDate: string }>;
      const cached = sessionStorage.getItem(`voibee-flight:${query.get("tui")}`);
      const cachedResult = cached ? JSON.parse(cached) as { result?: Flight } : null;
      if (legs.length < 2 || (cachedResult?.result && Array.isArray(cachedResult.result.Trips))) return;
      setTripType("multi-city");
      setMultiCityLegs(legs);
      setForm(legs[0]);
      restored.current = true;
      setLoading(true);
      portalFlightFetch("/api/storefront/flights/search", { method: "POST", body: JSON.stringify({ FareType: "MC", ADT: 1, CHD: 0, INF: 0, Cabin: "E", Source: "LV", Mode: "AS", Trips: legs.map((leg) => ({ From: leg.origin, To: leg.destination, ReturnDate: "", OnwardDate: leg.departureDate, TUI: "" })), Parameters: { Airlines: "", GroupType: "", Refundable: "", IsDirect: false, IsStudentFare: false, IsNearbyAirport: true, IsExtendedSearch: "false" } }) }).then((response) => response.json()).then((payload) => { if (!payload.success) throw new Error(payload.message || "Unable to restore multi-city search"); setResult(payload.data); if (payload.data?.TUI) storeSession(`voibee-flight:${payload.data.TUI}`, JSON.stringify({ result: payload.data, form: legs[0], tripType: "multi-city", multiCityLegs: legs })); }).catch((reason) => setError(reason instanceof Error ? reason.message : "Unable to restore multi-city search")).finally(() => setLoading(false));
    } catch { /* the standard restore path handles invalid URL state */ }
  }, []);
  useEffect(() => { const query = new URLSearchParams(window.location.search); const tui = query.get("tui"); const from = query.get("from") || ""; const to = query.get("to") || ""; const date = query.get("date") || ""; const savedReturnDate = query.get("returnDate") || ""; const savedTripType = query.get("tripType"); const encodedLegs = query.get("legs"); if (from || to || date) setForm({ origin: from, destination: to, departureDate: date }); if (savedTripType === "round-trip" || savedTripType === "multi-city") setTripType(savedTripType); if (savedReturnDate) setReturnDate(savedReturnDate); if (encodedLegs) { try { const legs = JSON.parse(encodedLegs); if (Array.isArray(legs) && legs.length > 1) setMultiCityLegs(legs); } catch { /* ignore an invalid URL cache */ } } if (!tui || restored.current) return; restored.current = true; const cached = sessionStorage.getItem(`voibee-flight:${tui}`); if (cached) { const saved = JSON.parse(cached) as { result: unknown; form?: typeof form; tripType?: "one-way" | "round-trip" | "multi-city"; returnDate?: string; multiCityLegs?: typeof multiCityLegs }; setResult(saved.result); const selections = readSavedSelections(tui, saved.result); if (selections) { setMultiSelections(selections.multi); setRoundSelection(selections.round); } if (saved.form) setForm(saved.form); if (saved.tripType) setTripType(saved.tripType); if (saved.returnDate) setReturnDate(saved.returnDate); if (saved.multiCityLegs?.length) setMultiCityLegs(saved.multiCityLegs); return; } setLoading(true); portalFlightFetch("/api/storefront/flights/get-exp-search", { method: "POST", body: JSON.stringify({ TUI: tui }) }).then((response) => response.json()).then((payload) => { if (!payload.success) throw new Error(payload.message || "Unable to restore flight search"); setResult(payload.data); }).catch((reason) => setError(reason instanceof Error ? reason.message : "Unable to restore flight search")).finally(() => setLoading(false)); }, []);

  const selectedAirport = (field: "origin" | "destination") => airports.find((airport) => airport.code === form[field]);
  const airportInput = (field: "origin" | "destination", label: string) => { const selected = selectedAirport(field); const list = airports.filter((airport) => `${airport.code} ${airport.city} ${airport.name}`.toLowerCase().includes(form[field].toLowerCase())).slice(0, 7); return <div className="relative min-h-[84px] border-b px-4 py-3 last:border-0 sm:min-h-27 sm:px-5 sm:py-4 lg:border-b-0 lg:border-r"><label className="text-sm font-medium text-slate-500">{label}</label>{selected && focus !== field ? <button type="button" className="mt-1 block text-left" onClick={() => setFocus(field)}><b className="block text-2xl leading-none sm:text-3xl">{selected.city}</b><span className="mt-2 block text-sm text-slate-600">{selected.code}, {selected.name}</span></button> : <Input autoFocus={focus === field} required placeholder="City or airport" value={form[field]} className="mt-1 h-11 border-0 p-0 text-xl font-extrabold uppercase shadow-none placeholder:text-base placeholder:font-semibold placeholder:normal-case focus-visible:ring-0" onFocus={() => setFocus(field)} onChange={(event) => setForm({ ...form, [field]: event.target.value.toUpperCase() })} />}{focus === field && list.length ? <div className="absolute inset-x-0 top-full z-40 mt-2 overflow-hidden rounded-2xl border bg-white py-1 shadow-2xl">{list.map((airport) => <button type="button" key={airport.code} className="block w-full px-5 py-3 text-left hover:bg-primary/5" onMouseDown={(event) => event.preventDefault()} onClick={() => { setForm({ ...form, [field]: airport.code }); setFocus(null); }}><b className="block">{airport.city}</b><span className="text-sm text-slate-500">{airport.code}, {airport.name}</span></button>)}</div> : null}</div>; };
  const multiCityAirportInput = (legIndex: number, field: "origin" | "destination", label: string) => { const leg = multiCityLegs[legIndex]; const value = leg[field]; const focusKey = `leg-${legIndex}-${field}`; const selected = airports.find((airport) => airport.code === value); const list = airports.filter((airport) => `${airport.code} ${airport.city} ${airport.name}`.toLowerCase().includes(value.toLowerCase())).slice(0, 7); const update = (nextValue: string) => setMultiCityLegs((current) => current.map((item, index) => index === legIndex ? { ...item, [field]: nextValue } : item)); return <div className="relative col-span-2 min-h-25 border-b px-5 py-4 lg:col-span-1 lg:border-b-0 lg:border-r"><label className="text-sm font-medium text-slate-500">{label}</label>{selected && focus !== focusKey ? <button type="button" className="mt-1 block text-left" onClick={() => setFocus(focusKey)}><b className="block text-xl leading-none sm:text-2xl">{selected.city}</b><span className="mt-1.5 block text-sm text-slate-600">{selected.code}, {selected.name}</span></button> : <Input autoFocus={focus === focusKey} required placeholder="Airport" value={value} className="mt-2 h-auto border-0 p-0 text-lg font-extrabold uppercase shadow-none focus-visible:ring-0" onFocus={() => setFocus(focusKey)} onChange={(event) => update(event.target.value.toUpperCase())} />}{focus === focusKey && list.length ? <div className="absolute inset-x-0 top-full z-40 mt-2 overflow-hidden rounded-2xl border bg-white py-1 shadow-2xl">{list.map((airport) => <button type="button" key={airport.code} className="block w-full px-5 py-3 text-left hover:bg-primary/5" onMouseDown={(event) => event.preventDefault()} onClick={() => { update(airport.code); setFocus(null); }}><b className="block">{airport.city}</b><span className="text-sm text-slate-500">{airport.code}, {airport.name}</span></button>)}</div> : null}</div>; };
  function persistSelection(patch: SavedSelection) {
    const tui = String((result as Flight | null)?.TUI || "");
    if (!tui) return;
    try { const current = JSON.parse(sessionStorage.getItem(selectionKey(tui)) || "{}") as SavedSelection; sessionStorage.setItem(selectionKey(tui), JSON.stringify({ ...current, ...patch })); } catch { /* storage unavailable */ }
  }
  function changeTripType(next: "one-way" | "round-trip" | "multi-city") {
    setTripType(next);
    setActiveMultiLeg(0);
    setMultiSelections({});
    setRoundSelection({});
  }
  // Each multi-city journey has its own results, so filters chosen for one
  // journey (airline, price) must not silently empty the next one.
  function goToLeg(index: number, scroll = false) {
    setActiveMultiLeg(index);
    setFilters(emptyFilters);
    if (scroll) window.requestAnimationFrame(() => document.getElementById("multi-city-journeys")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  function selectMultiFlight(flight: Flight) {
    const next = { ...multiSelections, [activeMultiLeg]: flight };
    setMultiSelections(next);
    persistSelection({ multi: Object.fromEntries(Object.entries(next).map(([leg, item]) => [leg, flightId(item)])) });
    if (activeMultiLeg < multiCityLegs.length - 1) goToLeg(activeMultiLeg + 1, true);
  }
  function selectRoundFlight(direction: "onward" | "returning", flight: Flight) {
    setRoundSelection((current) => {
      const next = { ...current, [direction]: flight };
      if (roundFareType === "RS" && next.onward && next.returning && !specialFareMatch(next.onward, next.returning)) {
        if (direction === "onward") delete next.returning; else delete next.onward;
      }
      return next;
    });
    persistSelection({ [direction]: flightId(flight) });
  }
  // WebSettings must be called right after ExpressSearch with the search TUI:
  // it lists the airlines for which SSR (meals, baggage) and SeatLayout are
  // enabled. One call per search TUI (each multi-city leg has its own).
  const webSettingsCalls = useRef(new Map<string, Promise<WebSettings | undefined>>());
  const webSettingsFor = useCallback((tui: string) => {
    if (!tui) return Promise.resolve(undefined);
    const existing = webSettingsCalls.current.get(tui);
    if (existing) return existing;
    const call = portalFlightFetch("/api/storefront/flights/web-settings", { method: "POST", body: JSON.stringify({ TUI: tui }) })
      .then((response) => response.json()).then((payload) => payload?.success ? pickWebSettings(payload.data) : undefined).catch(() => undefined);
    call.then((settings) => { if (!settings) webSettingsCalls.current.delete(tui); });
    webSettingsCalls.current.set(tui, call);
    return call;
  }, []);
  useEffect(() => {
    const current = result as Flight | null;
    if (!current) return;
    const tuis = current.MultiCity && Array.isArray(current.Trips) ? (current.Trips as Flight[]).map((leg) => String(leg?.TUI || "")) : [String(current.TUI || "")];
    tuis.filter(Boolean).forEach((tui) => { void webSettingsFor(tui); });
  }, [result, webSettingsFor]);

  async function runSearch(searchForm: typeof form) { setFocus(null); setLoading(true); setError(null); setResult(null); setActiveMultiLeg(0); setMultiSelections({}); setRoundSelection({}); retriedMultiLegs.current.clear(); setFilters({ search: "", nonStop: false, refundable: false, airlines: [], maxFare: 0 }); try { const isRoundTrip = tripType === "round-trip"; const isMultiCity = tripType === "multi-city"; if (isRoundTrip && (!returnDate || returnDate < searchForm.departureDate)) throw new Error("Choose a return date on or after your departure date."); if (isMultiCity && (multiCityLegs.length < 2 || multiCityLegs.some((leg) => !leg.origin || !leg.destination || !leg.departureDate))) throw new Error("Complete the from, to, and departure date for every city."); if (isMultiCity && multiCityLegs.some((leg, index) => index > 0 && leg.departureDate < multiCityLegs[index - 1].departureDate)) throw new Error("Each multi-city departure date must be on or after the previous leg."); const trips = isMultiCity ? multiCityLegs.map((leg) => ({ From: leg.origin, To: leg.destination, ReturnDate: "", OnwardDate: leg.departureDate, TUI: "" })) : [{ From: searchForm.origin, To: searchForm.destination, ReturnDate: isRoundTrip ? returnDate : "", OnwardDate: searchForm.departureDate, TUI: "" }]; const searchWith = (fareType: string) => portalFlightFetch("/api/storefront/flights/search", { method: "POST", body: JSON.stringify({ FareType: fareType, ADT: passengers.adults, CHD: passengers.children, INF: passengers.infants, Cabin: passengers.cabin, Source: isRoundTrip || isMultiCity ? "LV" : "CF", Mode: "AS", Trips: trips, Parameters: { Airlines: "", GroupType: "", Refundable: "", IsDirect: false, IsStudentFare: false, IsNearbyAirport: true, IsExtendedSearch: "false" } }) }); let response = await searchWith(isMultiCity ? "MC" : isRoundTrip ? "RS" : "ON"); let payload = await response.json(); let usedFareType: "RS" | "RT" = "RS"; if (isRoundTrip && response.ok && payload.success && !specialFarePairs(payload.data)) { response = await searchWith("RT"); payload = await response.json(); usedFareType = "RT"; } if (!response.ok || !payload.success) throw new Error(payload.message || "Flight search failed"); setRoundFareType(usedFareType); setResult(payload.data); if (payload.data?.TUI) { storeSession(`voibee-flight:${payload.data.TUI}`, JSON.stringify({ result: payload.data, form: searchForm, tripType, returnDate, multiCityLegs, roundFareType: usedFareType })); const primaryLeg = isMultiCity ? multiCityLegs[0] : searchForm; const legQuery = isMultiCity ? `&tripType=multi-city&legs=${encodeURIComponent(JSON.stringify(multiCityLegs))}` : isRoundTrip ? `&returnDate=${encodeURIComponent(returnDate)}&tripType=round-trip` : ""; window.history.replaceState(null, "", `${window.location.pathname}?tui=${encodeURIComponent(payload.data.TUI)}&from=${encodeURIComponent(primaryLeg.origin)}&to=${encodeURIComponent(primaryLeg.destination)}&date=${encodeURIComponent(primaryLeg.departureDate)}${legQuery}${packageDraft ? `&package=${encodeURIComponent(packageDraft.slug)}` : ""}`); } } catch (reason) { setError(reason instanceof Error ? reason.message : "Flight search failed"); } finally { setLoading(false); } }
  function search(event: React.FormEvent) { event.preventDefault(); void runSearch(form); }
  // Prices one selection with SmartPricer → GetSPricer. A round trip is priced
  // as one RT request (two flights); every multi-city leg is priced on its own
  // because Benzy books domestic multi-city as separate one-way itineraries.
  async function priceLeg(searchTui: string, selected: Flight[]): Promise<CheckoutLeg> {
    const roundTrip = selected.length > 1;
    // Benzy: pricing must always use Source "SF" (store first) — other sources break SSR and GetSPricer.
    // A Round Trip Special pair is priced with TripType "RS" (Benzy rejects "RT" for an RS search TUI).
    const source = "SF";
    const smart = await portalFlightFetch("/api/storefront/flights/smart-pricer", { method: "POST", body: JSON.stringify({ Trips: selected.map((item, order) => ({ Amount: netFare(item), Index: String(val(item, "Index") || ""), OrderID: order + 1, TUI: searchTui })), Mode: "SS", Options: "A", Source: source, TripType: roundTrip ? (roundFareType === "RS" ? "RS" : "RT") : "ON" }) }).then((response) => response.json());
    if (!smart.success) throw new Error(smart.message || "Unable to price this flight. Please choose another flight.");
    const smartTui = String(smart.data?.TUI || "");
    // Code 1500: the airline changed the fare since search. Benzy allows
    // continuing with the new fare once the customer has seen it.
    const smartMessage = String(smart.data?.Code) === "1500" && Array.isArray(smart.data?.Msg) ? (smart.data.Msg as unknown[]).join(" ") : "";
    const live = await portalFlightFetch("/api/storefront/flights/get-s-pricer", { method: "POST", body: JSON.stringify({ TUI: smartTui }) }).then((response) => response.json());
    if (!live.success) throw new Error(live.message || "Unable to confirm the live fare. Please try again.");
    const data = live.data as Flight;
    const message = Array.isArray(data?.Msg) ? (data.Msg as unknown[]).join(" ") : "";
    if (!Array.isArray(data?.Trips) || !(data.Trips as unknown[]).length) throw new Error(message || "This fare is no longer available. Please choose another flight.");
    const webSettings = await webSettingsFor(searchTui);
    return { searchTui, smartTui, pricingTui: String(data.TUI || smartTui), source, data, webSettings, fareChangeMessage: String(data.Code) === "1500" ? message || "The airline changed the fare for this flight." : smartMessage || undefined };
  }
  async function viewPrice(groups: Array<{ searchTui: string; flights: Flight[] }>) {
    setFareJourneyTab(0);
    setFareOpen(true);
    setCheckout(null);
    setPriceError("");
    setPriceLoading(true);
    try {
      if (!groups.length || groups.some((group) => !group.searchTui || !group.flights.length)) throw new Error("Select a flight for every journey first.");
      const legs = await Promise.all(groups.map((group) => priceLeg(group.searchTui, group.flights)));
      // International when any airport of the priced flights is outside India.
      const countries = legs.flatMap((leg) => (Array.isArray(leg.data?.Trips) ? leg.data.Trips as Flight[] : []).flatMap((trip) => Array.isArray(trip?.Journey) ? trip.Journey as Flight[] : []).flatMap((journey) => Array.isArray(journey?.Segments) ? journey.Segments as Flight[] : []).flatMap((segment) => { const info = (segment?.Flight || {}) as Flight; return [String(info.DepartureCode || ""), String(info.ArrivalCode || "")]; })).map((code) => airports.find((airport) => airport.code === code)?.country);
      const international = countries.length && countries.every(Boolean) ? countries.some((country) => !/^india$/i.test(String(country))) : undefined;
      const next: FlightCheckout = { id: legs[0].pricingTui, tripType, pax: { adults: passengers.adults, children: passengers.children, infants: passengers.infants }, legs, international, createdAt: Date.now(), ...(packageDraft ? { packageSlug: packageDraft.slug } : {}) };
      saveCheckout(next);
      setCheckout(next);
    } catch (reason) {
      setPriceError(reason instanceof Error ? reason.message : "Unable to load the live fare.");
    } finally {
      setPriceLoading(false);
    }
  }

  const isRoundTrip = tripType === "round-trip";
  const isMultiCity = tripType === "multi-city";
  const multiCityResults = isMultiCity && Array.isArray((result as Flight | null)?.Trips) ? (result as Flight).Trips as unknown[] : [];
  const activeMultiResult = multiCityResults[activeMultiLeg];
  const refreshMultiCityLeg = async (legIndex: number) => {
    const leg = multiCityLegs[legIndex];
    if (!leg || refreshingMultiLeg !== null) return;
    setRefreshingMultiLeg(legIndex);
    setError(null);
    try {
      const response = await portalFlightFetch("/api/storefront/flights/search", {
        method: "POST",
        body: JSON.stringify({
          FareType: "ON", ADT: passengers.adults, CHD: passengers.children, INF: passengers.infants,
          Cabin: passengers.cabin, Source: "CF", Mode: "AS",
          Trips: [{ From: leg.origin, To: leg.destination, ReturnDate: "", OnwardDate: leg.departureDate, TUI: "" }],
          Parameters: { Airlines: "", GroupType: "", Refundable: "", IsDirect: false, IsStudentFare: false, IsNearbyAirport: true, IsExtendedSearch: "false" },
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.message || `Unable to refresh flight ${legIndex + 1}`);
      setResult((current: unknown) => {
        if (!current || typeof current !== "object") return current;
        const currentTrips = Array.isArray((current as Flight).Trips) ? [...((current as Flight).Trips as unknown[])] : [];
        currentTrips[legIndex] = payload.data;
        return { ...(current as Flight), MultiCity: true, Trips: currentTrips };
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : `Unable to refresh flight ${legIndex + 1}`);
    } finally {
      setRefreshingMultiLeg(null);
    }
  };
  useEffect(() => {
    if (!isMultiCity || !result || !multiCityLegs[activeMultiLeg] || getFlights(activeMultiResult).length || retriedMultiLegs.current.has(activeMultiLeg) || refreshingMultiLeg !== null) return;
    retriedMultiLegs.current.add(activeMultiLeg);
    void refreshMultiCityLeg(activeMultiLeg);
  }, [activeMultiLeg, activeMultiResult, isMultiCity, multiCityLegs, result, refreshingMultiLeg]);
  const flights = isMultiCity ? getFlights(activeMultiResult) : getFlights(result);
  const hasMultiResults = isMultiCity && multiCityResults.length > 0;
  const currency = String((activeMultiResult as Flight | null)?.CurrencyCode || (result as Flight | null)?.CurrencyCode || "INR");
  const visible = useMemo(() => flights.filter((flight) => { const stops = Number(val(flight, "Stops", "Hops") || 0); const isRefundable = String(val(flight, "Refundable") || "").toUpperCase() === "Y"; return (!filters.search || carrier(flight).toLowerCase().includes(filters.search.toLowerCase())) && (!filters.nonStop || stops === 0) && (!filters.refundable || isRefundable) && (!filters.airlines.length || filters.airlines.includes(carrier(flight))) && (!filters.maxFare || fare(flight) <= filters.maxFare); }).sort((a, b) => fare(a) - fare(b)), [flights, filters]);
  const selectDate = (departureDate: string) => { if (!form.origin || !form.destination || departureDate === form.departureDate || loading) return; const nextForm = { ...form, departureDate }; setForm(nextForm); void runSearch(nextForm); };
  const changeDay = (days: number) => { const date = new Date(`${form.departureDate}T12:00:00`); date.setDate(date.getDate() + days); selectDate(date.toISOString().slice(0, 10)); };
  const searched = result !== null;
  const paxTotal = passengers.adults + passengers.children + passengers.infants;
  const roundSpecial = isRoundTrip && roundFareType === "RS";
  const onwardAll = isRoundTrip ? visible.filter((flight) => String(val(flight, "From") || "").toUpperCase() === form.origin.toUpperCase()) : visible;
  const returnAll = isRoundTrip ? visible.filter((flight) => String(val(flight, "From") || "").toUpperCase() === form.destination.toUpperCase()) : [];
  // Round Trip Special: hide flights that have no valid partner, and once an
  // onward flight is chosen show only the returns that can be booked with it.
  const onwardFlights = roundSpecial ? onwardAll.filter((flight) => returnAll.some((back) => specialFareMatch(flight, back))) : onwardAll;
  const returnFlights = roundSpecial ? returnAll.filter((back) => (roundSelection.onward ? specialFareMatch(roundSelection.onward, back) : onwardAll.some((flight) => specialFareMatch(flight, back)))) : returnAll;
  const roundTotal = fare(roundSelection.onward || {}) + fare(roundSelection.returning || {});
  // Supplier times are local ISO strings; a return must leave after the onward flight lands.
  const roundTimesClash = Boolean(roundSelection.onward && roundSelection.returning && String(val(roundSelection.returning, "DepartureTime") || "") <= String(val(roundSelection.onward, "ArrivalTime") || ""));
  const roundTripResults = <div className="space-y-6">
    <div className="grid grid-cols-2 rounded-xl border bg-white p-1 lg:hidden" role="tablist" aria-label="Round trip flights">
      <button type="button" role="tab" aria-selected={mobileRoundTab === "onward"} onClick={() => setMobileRoundTab("onward")} className={`rounded-lg px-3 py-2.5 text-sm font-bold ${mobileRoundTab === "onward" ? "bg-primary text-white shadow-sm" : "text-slate-600"}`}>Onward</button>
      <button type="button" role="tab" aria-selected={mobileRoundTab === "return"} onClick={() => setMobileRoundTab("return")} className={`rounded-lg px-3 py-2.5 text-sm font-bold ${mobileRoundTab === "return" ? "bg-primary text-white shadow-sm" : "text-slate-600"}`}>Return</button>
    </div>
    <div className="lg:hidden">
      {mobileRoundTab === "onward" ? <RoundTripColumn travellers={paxTotal} title={`Onward · ${form.origin} to ${form.destination}`} flights={onwardFlights} currency={currency} selected={roundSelection.onward} actionLabel="Select onward" onSelect={(flight) => { selectRoundFlight("onward", flight); setMobileRoundTab("return"); }} /> : <RoundTripColumn travellers={paxTotal} title={`Return · ${form.destination} to ${form.origin}`} flights={returnFlights} currency={currency} selected={roundSelection.returning} actionLabel="Select return" onSelect={(flight) => selectRoundFlight("returning", flight)} />}
    </div>
    <div className="hidden min-w-0 gap-5 lg:grid lg:grid-cols-2">
      <RoundTripColumn travellers={paxTotal} title={`Onward · ${form.origin} to ${form.destination}`} flights={onwardFlights} currency={currency} selected={roundSelection.onward} actionLabel="Select onward" onSelect={(flight) => selectRoundFlight("onward", flight)} />
      <RoundTripColumn travellers={paxTotal} title={`Return · ${form.destination} to ${form.origin}`} flights={returnFlights} currency={currency} selected={roundSelection.returning} actionLabel="Select return" onSelect={(flight) => selectRoundFlight("returning", flight)} />
    </div>
    {roundSelection.onward || roundSelection.returning ? <div className="sticky bottom-3 z-20 overflow-hidden rounded-2xl bg-slate-950/95 p-4 text-white shadow-2xl backdrop-blur sm:pr-44"><div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"><div className="flex min-w-0 gap-4 overflow-x-auto">{([["onward", `Onward · ${form.origin}-${form.destination}`], ["returning", `Return · ${form.destination}-${form.origin}`]] as const).map(([direction, title]) => { const selected = roundSelection[direction]; return <button type="button" key={direction} onClick={() => setMobileRoundTab(direction === "onward" ? "onward" : "return")} className="flex min-w-52 items-center gap-3 border-r border-white/20 pr-4 text-left last:border-0">{selected ? <AirlineLogo flight={selected} /> : null}<span><span className="block text-xs text-white/60">{title}</span><span className="mt-0.5 block font-bold">{selected ? `${carrier(selected)} ${String(val(selected, "FlightNo") || "").trim()}` : "Not selected"}</span><span className="block text-sm text-white/75">{selected ? `${time(val(selected, "DepartureTime"))} → ${time(val(selected, "ArrivalTime"))} · ${currency} ${fare(selected).toLocaleString("en-IN")}` : "Choose a flight"}</span></span></button>; })}</div><div className="flex shrink-0 items-center justify-between gap-4"><div className="text-right"><p className="text-xs text-white/60">Onward + return{paxTotal > 1 ? ` · ${paxTotal} travellers` : ""}</p><p className="text-xl font-extrabold">{currency} {roundTotal.toLocaleString("en-IN")}</p></div><Button className="rounded-xl bg-blue-500 px-6 hover:bg-blue-400" disabled={!roundSelection.onward || !roundSelection.returning || roundTimesClash} onClick={() => void viewPrice([{ searchTui: String((result as Flight | null)?.TUI || ""), flights: [roundSelection.onward!, roundSelection.returning!] }])}>{roundTimesClash ? "Return departs before onward lands" : roundSelection.onward && roundSelection.returning ? "View total fare" : `Select ${roundSelection.onward ? "return" : "onward"} flight`}<ChevronRight className="size-4" /></Button></div></div></div> : null}
  </div>;
  const multiCityResultsView = <div className="space-y-5">
    <div id="multi-city-journeys" className="scroll-mt-28 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-sm" role="tablist" aria-label="Multi-city journeys">
      <div className="flex min-w-max gap-2">
        {multiCityLegs.map((leg, index) => {
          const selected = multiSelections[index];
          return <button key={`${leg.origin}-${leg.destination}-${index}`} type="button" role="tab" aria-selected={activeMultiLeg === index} onClick={() => goToLeg(index)} className={`min-w-52 rounded-xl px-4 py-3 text-left transition ${activeMultiLeg === index ? "bg-primary text-white shadow" : "text-slate-700 hover:bg-primary/5"}`}><span className="block text-xs font-semibold opacity-75">Flight {index + 1}</span><span className="mt-1 block font-extrabold">{leg.origin || "From"} <ArrowRight className="inline size-3.5" /> {leg.destination || "To"}</span><span className="mt-1 block text-xs opacity-80">{selected ? `${carrier(selected)} · ${time(val(selected, "DepartureTime"))}` : leg.departureDate ? dateLabel(leg.departureDate) : "Select a flight"}</span></button>;
        })}
      </div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-semibold text-primary">Flight {activeMultiLeg + 1} of {multiCityLegs.length}</p><h2 className="text-xl font-extrabold">{multiCityLegs[activeMultiLeg]?.origin} <ArrowRight className="inline size-4" /> {multiCityLegs[activeMultiLeg]?.destination}</h2></div><span className="text-sm text-slate-500">Choose a flight for this journey</span></div>
    <div className="grid gap-5 lg:grid-cols-[250px_minmax(0,1fr)]"><div className="hidden lg:block"><FilterPanel filters={filters} setFilters={setFilters} flights={flights} /></div><div className="min-w-0">{refreshingMultiLeg === activeMultiLeg && !flights.length ? <div className="space-y-3">{[1, 2, 3].map((item) => <div key={item} className="h-32 animate-pulse rounded-2xl border bg-white" />)}<p className="text-center text-sm font-semibold text-primary">Loading flights for this journey…</p></div> : visible.length ? <div className="space-y-3">{visible.map((flight, index) => <FlightCard key={`${String(val(flight, "Index", "FlightNo"))}-${index}`} travellers={paxTotal} flight={flight} currency={currency} actionLabel={multiSelections[activeMultiLeg] === flight ? "Selected" : "Select flight"} onView={() => selectMultiFlight(flight)} />)}</div> : flights.length ? <div className="rounded-2xl border border-dashed bg-white p-8 text-center"><p className="font-bold">No flights match your filters</p><p className="mt-1 text-sm text-slate-500">{flights.length} flights are available for this journey.</p><Button className="mt-4 rounded-xl" variant="outline" onClick={() => setFilters(emptyFilters)}>Clear filters</Button></div> : <div className="rounded-2xl border border-dashed bg-white p-8 text-center"><p className="font-bold">No flights found for {multiCityLegs[activeMultiLeg]?.origin} → {multiCityLegs[activeMultiLeg]?.destination}</p><p className="mt-1 text-sm text-slate-500">The airline did not return flights for this date. Try again or change this journey&apos;s date.</p><Button className="mt-4 rounded-xl" variant="outline" onClick={() => { retriedMultiLegs.current.delete(activeMultiLeg); void refreshMultiCityLeg(activeMultiLeg); }}>Search this journey again</Button></div>}</div></div>
    <div className="sticky bottom-3 z-20 overflow-hidden rounded-2xl bg-slate-950/95 p-4 backdrop-blur sm:pr-44 text-white shadow-2xl"><div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"><div className="flex min-w-0 gap-4 overflow-x-auto">{multiCityLegs.map((leg, index) => { const selected = multiSelections[index]; return <div key={index} className="min-w-44 border-r border-white/20 pr-4 last:border-0"><p className="text-xs text-white/60">Flight {index + 1} · {leg.origin}-{leg.destination}</p><p className="mt-1 font-bold">{selected ? carrier(selected) : "Not selected"}</p><p className="text-sm text-white/75">{selected ? `${time(val(selected, "DepartureTime"))} → ${time(val(selected, "ArrivalTime"))}` : "Choose a flight"}</p></div>; })}</div><Button className="shrink-0 rounded-xl bg-blue-500 px-6 hover:bg-blue-400" disabled={!multiSelections[activeMultiLeg]} onClick={() => { const missing = multiCityLegs.findIndex((_, legIndex) => !multiSelections[legIndex]); if (missing >= 0 && missing !== activeMultiLeg) { goToLeg(missing, true); return; } if (activeMultiLeg < multiCityLegs.length - 1) goToLeg(activeMultiLeg + 1, true); else void viewPrice(multiCityLegs.map((_, legIndex) => ({ searchTui: String((multiCityResults[legIndex] as Flight | undefined)?.TUI || ""), flights: multiSelections[legIndex] ? [multiSelections[legIndex]] : [] }))); }}>{activeMultiLeg < multiCityLegs.length - 1 ? "Next flight" : "View total fare"}<ChevronRight className="size-4" /></Button></div></div>
  </div>;
  const startBooking = () => {
    if (!checkout) return;
    setFareOpen(false);
    router.push(`/flights/booking?checkout=${encodeURIComponent(checkout.id)}`);
  };
  const fareJourneys = checkout ? checkoutJourneys(checkout) : [];
  const activeFareJourney = fareJourneys[Math.min(fareJourneyTab, Math.max(fareJourneys.length - 1, 0))];

  return <main className="flights-page min-h-screen bg-[#f7f8fc] pb-14" onClick={() => setFocus(null)}>
    <section className="bg-[linear-gradient(110deg,#0f4f8b,#0c376d)] px-4 pb-6 pt-6 text-white sm:px-5 sm:pb-8 sm:pt-12"><div className="mx-auto max-w-7xl lg:px-8">{packageDraft ? <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/12 px-4 py-3 text-sm"><p><b>Flights for your package{packageDraft.tripTitle ? `: ${packageDraft.tripTitle}` : ""}</b><span className="block text-white/80">{packageDraft.seats} traveller{packageDraft.seats === 1 ? "" : "s"} from your booking · pick the cities and flights; you pay for the package and flights together.</span></p><Link href={`/booking-review?package=${encodeURIComponent(packageDraft.slug)}`} className="rounded-full bg-white px-4 py-2 font-semibold text-primary">Back to package</Link></div> : null}<p className="text-xs font-semibold uppercase tracking-[.18em] text-white/70 sm:text-sm">Voibee Flights</p><div className="mt-1 flex flex-wrap items-center justify-between gap-3 sm:mt-2 sm:gap-4"><h1 className="text-2xl font-extrabold sm:text-3xl">Find your perfect flight</h1><div role="radiogroup" aria-label="Trip type" className="grid w-full grid-cols-3 rounded-full bg-white/15 p-1 text-[13px] font-semibold backdrop-blur sm:flex sm:w-auto sm:text-sm"><button type="button" role="radio" aria-checked={tripType === "one-way"} onClick={() => changeTripType("one-way")} className={`flex min-h-10 items-center justify-center gap-1 whitespace-nowrap rounded-full px-2 py-2 transition sm:gap-2 sm:px-4 ${tripType === "one-way" ? "bg-white text-slate-900 shadow" : "text-white hover:bg-white/10"}`}><span className={`size-3.5 shrink-0 rounded-full border-2 sm:size-4 ${tripType === "one-way" ? "border-blue-500 bg-blue-500 ring-2 ring-white ring-offset-1 ring-offset-blue-500" : "border-white"}`} />One Way</button><button type="button" role="radio" aria-checked={tripType === "round-trip"} onClick={() => changeTripType("round-trip")} className={`flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2 py-2 transition sm:gap-2 sm:px-4 ${tripType === "round-trip" ? "bg-white text-slate-900 shadow" : "text-white hover:bg-white/10"}`}><span className={`size-3.5 shrink-0 rounded-full border-2 sm:size-4 ${tripType === "round-trip" ? "border-blue-500 bg-blue-500 ring-2 ring-white ring-offset-1 ring-offset-blue-500" : "border-white"}`} />Round Trip</button><button type="button" role="radio" aria-checked={tripType === "multi-city"} onClick={() => changeTripType("multi-city")} className={`flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2 py-2 transition sm:gap-2 sm:px-4 ${tripType === "multi-city" ? "bg-white text-slate-900 shadow" : "text-white hover:bg-white/10"}`}><span className={`size-3.5 shrink-0 rounded-full border-2 sm:size-4 ${tripType === "multi-city" ? "border-blue-500 bg-blue-500 ring-2 ring-white ring-offset-1 ring-offset-blue-500" : "border-white"}`} />Multi City</button></div></div>{tripType === "multi-city" ? <form onSubmit={search} onClick={(event) => event.stopPropagation()} className="mt-7 space-y-3">{multiCityLegs.map((leg, index) => <div key={index} className="grid overflow-visible rounded-2xl bg-white text-slate-900 shadow-xl lg:grid-cols-[.5fr_.7fr_.7fr_auto]"><div className="border-b px-5 py-4 text-sm font-bold text-primary lg:border-b-0 lg:border-r lg:pt-7">Flight {index + 1}</div>{multiCityAirportInput(index, "origin", "From")}{multiCityAirportInput(index, "destination", "To")}<div className="min-h-20 border-b px-5 py-4 lg:border-b-0 lg:border-r"><label className="text-sm font-medium text-slate-500">Departure</label><div className="mt-1 flex items-center gap-2"><CalendarDays className="size-5 text-primary" /><Input required type="date" min={index ? multiCityLegs[index - 1].departureDate : undefined} value={leg.departureDate} className="h-auto border-0 bg-transparent p-0 text-lg font-extrabold shadow-none focus-visible:ring-0 [color-scheme:light]" onChange={(event) => setMultiCityLegs((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, departureDate: event.target.value } : item))} /></div></div>{multiCityLegs.length > 2 ? <button type="button" onClick={() => setMultiCityLegs((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="m-3 self-center rounded-xl p-3 text-slate-500 hover:bg-red-50 hover:text-red-600" aria-label={`Remove flight ${index + 1}`}><X className="size-5" /></button> : <div className="hidden lg:block" />}</div>)}<div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/20 bg-white/10 p-3 backdrop-blur"><button type="button" onClick={() => setMultiCityLegs((current) => current.length >= 5 ? current : [...current, { origin: current[current.length - 1]?.destination || "", destination: "", departureDate: current[current.length - 1]?.departureDate || "" }])} disabled={multiCityLegs.length >= 5} className="rounded-xl border border-white/40 bg-white/10 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50">+ Add another city</button><button type="button" onClick={() => setTravellerPicker(true)} className="rounded-xl bg-white px-4 py-3 text-left text-slate-900"><span className="block text-xs text-slate-500">Travellers & Class</span><b>{passengers.adults + passengers.children + passengers.infants} Traveller{passengers.adults + passengers.children + passengers.infants === 1 ? "" : "s"} · {({ E: "Economy", PE: "Premium Economy", B: "Business", F: "First Class" } as Record<string, string>)[passengers.cabin]}</b></button><Button className="min-h-12 rounded-xl bg-white px-7 text-primary hover:bg-white/90" disabled={loading}>{loading ? "Searching…" : <><Search className="size-5" />Search multi-city</>}</Button></div></form> : <form onSubmit={search} onClick={(event) => event.stopPropagation()} className={`mt-7 grid overflow-visible rounded-2xl bg-white text-slate-900 shadow-xl ${tripType === "round-trip" ? "lg:grid-cols-[1fr_1fr_.78fr_.78fr_.78fr_200px]" : "lg:grid-cols-[1fr_1fr_.78fr.78fr_200px]"}`}>{airportInput("origin", "From")}{airportInput("destination", "To")}<div className="min-h-27 border-b px-5 py-4 lg:border-b-0 lg:border-r"><label className="text-sm font-medium text-slate-500">Departure</label><div className="mt-1 flex items-center gap-2"><CalendarDays className="size-5 text-primary" /><Input required type="date" value={form.departureDate} className="h-auto border-0 bg-transparent p-0 text-xl font-extrabold shadow-none focus-visible:ring-0 [color-scheme:light]" onChange={(event) => setForm({ ...form, departureDate: event.target.value })} /></div></div>{tripType === "round-trip" ? <div className="min-h-27 border-b px-5 py-4 lg:border-b-0 lg:border-r"><label className="text-sm font-medium text-slate-500">Return</label><div className="mt-1 flex items-center gap-2"><CalendarDays className="size-5 text-primary" /><Input required type="date" min={form.departureDate} value={returnDate} className="h-auto border-0 bg-transparent p-0 text-xl font-extrabold shadow-none focus-visible:ring-0 [color-scheme:light]" onChange={(event) => setReturnDate(event.target.value)} /></div></div> : null}

     <button type="button" disabled={Boolean(packageDraft)} title={packageDraft ? "Travellers come from your package booking" : undefined} onClick={() => setTravellerPicker(true)} className="min-h-27 disabled:cursor-not-allowed border-b px-5 py-4 text-left text-slate-900 transition hover:bg-primary/5 lg:border-b-0 lg:border-r"><span className="block text-sm font-medium text-slate-500">Travellers & Class</span><b className="mt-1 block text-lg">{passengers.adults + passengers.children + passengers.infants} Traveller{passengers.adults + passengers.children + passengers.infants === 1 ? "" : "s"}</b><span className="mt-1 block text-sm text-slate-600">{({ E: "Economy", PE: "Premium Economy", B: "Business", F: "First Class" } as Record<string, string>)[passengers.cabin]}</span></button><Button className="m-3 min-h-15 self-center rounded-2xl text-base" disabled={loading}>{loading ? "Searching…" : <><Search className="size-5" />Search</>}</Button></form>}{travellerPicker ? <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/45 p-4" onClick={() => setTravellerPicker(false)}><div className="w-full max-w-md rounded-3xl bg-white p-6 text-slate-900 shadow-2xl" onClick={(event) => event.stopPropagation()}><h2 className="text-xl font-extrabold text-primary">Travellers & Class</h2>{([['adults','Adults (Above 12 Years)',1],['children','Children (2–12 Years)',0],['infants','Infants (0–23 Months)',0]] as const).map(([key,label,min]) => <div key={key} className="mt-5"><div className="flex justify-between font-semibold text-slate-900"><span>{label}</span><b>{passengers[key]}</b></div><div className="mt-3 flex flex-wrap gap-2">{Array.from({ length: 9 }, (_, i) => i + min).map((count) => <button key={count} type="button" onClick={() => setPassengers({ ...passengers, [key]: count })} className={`grid size-9 place-items-center rounded-lg ${passengers[key] === count ? 'bg-primary text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>{count}</button>)}</div></div>)}<div className="mt-6 space-y-3 border-t border-[#eadcc4] pt-5">{[['E','Economy'],['PE','Premium Economy'],['B','Business'],['F','First Class']].map(([code,label]) => <label key={code} className="flex items-center gap-3 text-slate-800"><input type="radio" checked={passengers.cabin === code} onChange={() => setPassengers({ ...passengers, cabin: code })} className="size-4 accent-primary" />{label}</label>)}</div><Button type="button" className="mt-6 w-full" onClick={() => setTravellerPicker(false)}>Apply</Button></div></div> : null}</div></section>
    {error ? <p className="mx-auto mt-6 max-w-7xl rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-destructive">{error}</p> : null}
    {loading ? <Loading /> : null}
    {!loading && (flights.length || hasMultiResults) ? <section className="mx-auto max-w-7xl px-5 py-7">
      {isMultiCity ? multiCityResultsView : <>
        <div className="mb-5"><p className="font-semibold text-primary">{flights.length} flights found</p><h2 className="text-xl font-bold">{form.origin} <ArrowRight className="inline size-4" /> {form.destination}</h2></div>
        {!isRoundTrip ? <div className="mb-5 flex items-center gap-2 overflow-auto rounded-xl border bg-white p-2"><CalendarDays className="ml-2 size-4 text-primary" /><button type="button" onClick={() => changeDay(-1)} aria-label="Previous day"><ChevronLeft /></button>{[-1, 0, 1, 2, 3, 4, 5, 6, 7].map((offset) => { const date = new Date(`${form.departureDate}T12:00:00`); date.setDate(date.getDate() + offset); const value = date.toISOString().slice(0, 10); return <button type="button" key={value} onClick={() => selectDate(value)} disabled={loading} className={`min-w-24 rounded-lg px-3 py-2 disabled:cursor-wait ${value === form.departureDate ? "bg-primary text-white" : "hover:bg-primary/5"}`}>{dateLabel(value)}</button>; })}<button type="button" onClick={() => changeDay(1)} aria-label="Next day"><ChevronRight /></button></div> : null}
        <div className="grid gap-5 lg:grid-cols-[250px_minmax(0,1fr)]"><div className="hidden lg:block"><FilterPanel filters={filters} setFilters={setFilters} flights={flights} /></div><div className="min-w-0">{isRoundTrip ? roundTripResults : visible.length ? <div className="space-y-3">{visible.map((flight, index) => <FlightCard key={`${String(val(flight, "Index", "FlightNo"))}-${index}`} travellers={paxTotal} flight={flight} currency={currency} onView={() => void viewPrice([{ searchTui: String((result as Flight | null)?.TUI || ""), flights: [flight] }])} />)}</div> : <EmptyResults onReset={() => setFilters({ search: "", nonStop: false, refundable: false, airlines: [], maxFare: 0 })} />}</div></div>
      </>}
    </section> : null}
    {!loading && !flights.length && !hasMultiResults ? <EmptyResults initial={!searched} onReset={() => { setResult(null); setError(null); setFocus("origin"); }} /> : null}
    {!loading && flights.length ? <button type="button" onClick={() => setFiltersOpen(true)} className="fixed bottom-6 right-5 z-30 grid size-14 place-items-center rounded-full bg-primary text-white shadow-xl lg:hidden" aria-label="Open filters"><Filter className="size-5" /></button> : null}
    {filtersOpen ? <div className="fixed inset-0 z-50 bg-slate-950/45 lg:hidden" onClick={() => setFiltersOpen(false)}><div className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-auto rounded-t-3xl bg-[#f7f8fc] p-4" onClick={(event) => event.stopPropagation()}><div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-300" /><FilterPanel filters={filters} setFilters={setFilters} flights={flights} onClose={() => setFiltersOpen(false)} /></div></div> : null}
    {fareOpen ? <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/55 p-3 sm:p-4" onClick={() => setFareOpen(false)}><div role="dialog" aria-modal="true" aria-label="Flight details and fare" className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
      <header className="flex items-start justify-between gap-4 border-b p-5 sm:p-6"><div><h2 className="text-xl font-extrabold sm:text-2xl">Flight details & fare</h2><p className="mt-1 text-sm text-slate-500">{fareJourneys.length > 1 ? `${fareJourneys.length} flights · review each tab before booking` : "Live fare confirmed with the airline"}</p></div><button type="button" className="rounded-full p-2 hover:bg-slate-100" onClick={() => setFareOpen(false)} aria-label="Close fare details"><X /></button></header>
      <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
        {priceLoading ? <div className="space-y-4"><div className="flex gap-2">{[1, 2].map((item) => <div key={item} className="h-16 w-44 animate-pulse rounded-xl bg-slate-100" />)}</div><div className="h-44 animate-pulse rounded-2xl bg-slate-50" /><div className="grid gap-3 md:grid-cols-2"><div className="h-32 animate-pulse rounded-2xl bg-slate-50" /><div className="h-32 animate-pulse rounded-2xl bg-slate-50" /></div><p className="text-center text-sm font-semibold text-primary">Confirming the live fare with the airline…</p></div>
          : priceError ? <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-5 text-sm text-destructive">{priceError}</div>
          : checkout && activeFareJourney ? <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
            <div className="min-w-0 space-y-4">
              <JourneyTabs tabs={journeyTabs(fareJourneys)} active={fareJourneyTab} onChange={setFareJourneyTab} />
              {checkout.legs.filter((leg) => leg.fareChangeMessage).map((leg, index) => <p key={index} className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><b>Fare updated:</b> {leg.fareChangeMessage}</p>)}
              <JourneyDetails journey={activeFareJourney} />
            </div>
            <aside className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-5 lg:sticky lg:top-0">
              <h3 className="font-bold">Fare summary</h3>
              <div className="space-y-2 text-sm">{fareJourneys.map((journey, index) => <button type="button" key={journey.key} onClick={() => setFareJourneyTab(index)} className={`flex w-full justify-between gap-3 rounded-lg px-2 py-1.5 text-left ${index === fareJourneyTab ? "bg-white shadow-sm" : "hover:bg-white/70"}`}><span><span className="block text-xs text-slate-500">{journey.label}</span><b>{journey.from} → {journey.to}</b></span><span className="shrink-0 font-semibold">{journey.netFare ? money(journey.netFare, checkoutCurrency(checkout)) : ""}</span></button>)}</div>
              <div className="border-t pt-3"><div className="flex justify-between text-lg font-extrabold"><span>Total</span><span>{money(checkoutNetAmount(checkout), checkoutCurrency(checkout))}</span></div><p className="mt-1 text-xs text-slate-500">For {checkout.pax.adults + checkout.pax.children + checkout.pax.infants} traveller{checkout.pax.adults + checkout.pax.children + checkout.pax.infants === 1 ? "" : "s"} · taxes included · seats, meals and extra baggage next</p></div>
              <Button className="w-full rounded-xl" onClick={startBooking}>Book now <ArrowRight className="size-4" /></Button>
            </aside>
          </div> : null}
      </div>
    </div></div> : null}
   
  </main>;
}
