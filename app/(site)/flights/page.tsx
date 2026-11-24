"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Filter, Plane, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { portalFlightFetch } from "@/lib/portal-api-client";

type Airport = { code: string; city: string; name: string };
type Flight = Record<string, unknown>;
type Filters = { search: string; nonStop: boolean; refundable: boolean; airlines: string[]; maxFare: number };

const val = (flight: Flight, ...keys: string[]) => keys.map((key) => flight[key]).find((item) => item !== undefined && item !== null && item !== "");
const fare = (flight: Flight) => [flight.GrossFare, flight.TotalFare, flight.NetFare, flight.Price].map(Number).find((amount) => Number.isFinite(amount) && amount > 0) || 0;
const carrier = (flight: Flight) => String(val(flight, "AirlineName", "Airline", "Provider") || "Flight").split("|")[0];
const airlineCode = (flight: Flight) => String(val(flight, "OAC", "VAC", "MAC", "Provider") || "").split("|")[0].trim().toUpperCase();
const time = (value: unknown) => typeof value === "string" && value.includes("T") ? new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }).format(new Date(value)) : String(value || "—");
const dateLabel = (value: string) => new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short" }).format(new Date(`${value}T12:00:00`));
const getFlights = (value: unknown): Flight[] => !value || typeof value !== "object" ? [] : Array.isArray(value) ? value.flatMap(getFlights) : ["FlightNo", "AirlineName", "DepartureTime", "GrossFare", "NetFare"].some((key) => key in (value as Flight)) ? [value as Flight] : Object.entries(value as Flight).filter(([key]) => !["TUI", "Code", "Msg", "success"].includes(key)).flatMap(([, item]) => getFlights(item));
const serviceText = (value: unknown, matcher: RegExp): string[] => {
  const found = new Set<string>();
  const visit = (item: unknown) => { if (!item || typeof item !== "object") return; if (Array.isArray(item)) { item.forEach(visit); return; } const record = item as Flight; const label = [record.Code, record.Type, record.Category, record.Description, record.Name].filter((part) => typeof part === "string").join(" "); const detail = [record.Description, record.Name, record.Text, record.Rule, record.Policy].find((part) => typeof part === "string" && part.trim()); if (matcher.test(label) && typeof detail === "string") found.add(detail.trim()); Object.values(record).forEach(visit); };
  visit(value); return Array.from(found);
};

function AirlineLogo({ flight }: { flight: Flight }) {
  const code = airlineCode(flight);
  return <span className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-md bg-white "><img src={`https://images.kiwi.com/airlines/64/${code}.png`} alt={`${carrier(flight)} logo`} className="z-10 size-8 object-contain" onError={(event) => { event.currentTarget.style.display = "none"; }} /><Plane className="absolute size-4 text-primary" /></span>;
}

function FlightCard({ flight, currency, onView, actionLabel = "View price", compact = false }: { flight: Flight; currency: string; onView: () => void; actionLabel?: string; compact?: boolean }) {
  const stops = Number(val(flight, "Stops", "Hops") || 0);
  return <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className={`grid gap-5 ${compact ? "2xl:grid-cols-[.9fr_1.4fr_.75fr]" : "lg:grid-cols-[1fr_1.7fr_.85fr]"}`}><div className="flex gap-3"><AirlineLogo flight={flight} /><div><b>{carrier(flight)}</b><p className="text-xs text-slate-500">{String(val(flight, "FlightNo") || "")}</p><span className="mt-3 inline-block rounded-full bg-slate-100 px-2 py-1 text-[11px]">{String(val(flight, "Refundable") || "").toUpperCase() === "Y" ? "Refundable" : "Non-refundable"}</span></div></div><div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3"><div><b className="text-xl">{time(val(flight, "DepartureTime"))}</b><p className="text-sm text-slate-500">{String(val(flight, "From") || "")}</p></div><div className="min-w-28 text-center text-xs text-slate-500"><span className="flex justify-center gap-1"><Clock3 className="size-3.5" />{String(val(flight, "Duration") || "—")}</span><div className="my-2 flex items-center"><span className="h-px flex-1 bg-primary/30" /><Plane className="mx-1 size-3 -rotate-45 text-primary" /><span className="h-px flex-1 bg-primary/30" /></div>{stops ? `${stops} stop` : "Non stop"}</div><div className="text-right"><b className="text-xl">{time(val(flight, "ArrivalTime"))}</b><p className="text-sm text-slate-500">{String(val(flight, "To") || "")}</p></div></div><div className="flex items-center justify-between border-t pt-4 lg:block lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0"><div><p className="text-xs text-slate-500">per traveller</p><b className="text-2xl">{currency} {fare(flight).toLocaleString("en-IN")}</b></div><Button className="mt-0 rounded-xl lg:mt-4" onClick={onView}>{actionLabel}</Button></div></div></article>;
}

function RoundTripColumn({ title, flights, currency, selected, actionLabel, onSelect }: { title: string; flights: Flight[]; currency: string; selected?: Flight; actionLabel: string; onSelect: (flight: Flight) => void }) {
  return <div className="min-w-0"><div className="mb-3 flex items-center justify-between gap-3"><h3 className="font-extrabold text-primary">{title}</h3><span className="shrink-0 text-xs text-slate-500">Choose one flight</span></div><div className="space-y-3">{flights.length ? flights.map((flight, index) => <FlightCard key={`${String(val(flight, "Index", "FlightNo"))}-${index}`} compact flight={flight} currency={currency} actionLabel={selected === flight ? "Selected" : actionLabel} onView={() => onSelect(flight)} />) : <p className="rounded-xl border border-dashed bg-white p-5 text-sm text-slate-500">No flights are available for this direction.</p>}</div></div>;
}

function FilterPanel({ filters, setFilters, flights, onClose }: { filters: Filters; setFilters: React.Dispatch<React.SetStateAction<Filters>>; flights: Flight[]; onClose?: () => void }) {
  const airlines = Array.from(new Set(flights.map(carrier))).filter(Boolean).sort();
  const highestFare = Math.max(...flights.map(fare), 0);
  const update = <K extends keyof Filters>(key: K, value: Filters[K]) => setFilters((current) => ({ ...current, [key]: value }));
  const toggleAirline = (name: string) => update("airlines", filters.airlines.includes(name) ? filters.airlines.filter((item) => item !== name) : [...filters.airlines, name]);

  return <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><div><h2 className="font-extrabold">Filters</h2><p className="text-xs text-slate-500">Refine your flight results</p></div>{onClose ? <button onClick={onClose} className="rounded-full p-2 hover:bg-slate-100" aria-label="Close filters"><X className="size-4" /></button> : null}</div><div className="mt-4 space-y-5"><div><label className="text-xs font-bold uppercase tracking-wide text-slate-600">Search airline</label><Input value={filters.search} onChange={(event) => update("search", event.target.value)} placeholder="Type airline name" className="mt-2 h-9 text-sm" /></div><div className="border-t pt-4"><p className="text-sm font-bold">Popular filters</p><label className="mt-3 flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={filters.nonStop} onChange={(event) => update("nonStop", event.target.checked)} className="size-4 accent-primary" />Non stop</label><label className="mt-3 flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={filters.refundable} onChange={(event) => update("refundable", event.target.checked)} className="size-4 accent-primary" />Refundable fares</label></div><div className="border-t pt-4"><p className="text-sm font-bold">Airlines</p><div className="mt-3 max-h-48 space-y-2 overflow-auto pr-1">{airlines.length ? airlines.map((name) => <label key={name} className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={filters.airlines.includes(name)} onChange={() => toggleAirline(name)} className="size-4 accent-primary" />{name}</label>) : <p className="text-xs text-slate-500">Airlines appear once results load.</p>}</div></div><div className="border-t pt-4"><div className="flex justify-between text-sm font-bold"><span>Flight price</span><span className="text-primary">{filters.maxFare ? `Up to ₹${filters.maxFare.toLocaleString("en-IN")}` : "Any price"}</span></div><input aria-label="Maximum flight price" type="range" min="0" max={highestFare || 1} step={500} value={filters.maxFare || highestFare || 1} onChange={(event) => update("maxFare", Number(event.target.value) === highestFare ? 0 : Number(event.target.value))} className="mt-3 w-full accent-primary" /><div className="flex justify-between text-[11px] text-slate-500"><span>₹0</span><span>₹{highestFare.toLocaleString("en-IN")}</span></div></div><Button type="button" variant="outline" className="w-full" onClick={() => setFilters({ search: "", nonStop: false, refundable: false, airlines: [], maxFare: 0 })}>Clear filters</Button></div></aside>;
}

function Loading() { return <section className="mx-auto max-w-7xl px-5 py-8"><p className="font-semibold text-primary">Searching the best available fares…</p><div className="mt-5 space-y-3">{Array.from({ length: 5 }).map((_, index) => <div key={index} className="h-36 animate-pulse rounded-2xl border bg-white p-5"><div className="h-5 w-36 rounded bg-slate-200" /><div className="mt-7 h-7 rounded bg-slate-100" /></div>)}</div></section>; }
function EmptyResults({ onReset, initial = false }: { onReset: () => void; initial?: boolean }) { return <section className="mx-auto flex max-w-7xl flex-col items-center px-5 py-16 text-center"><div className="relative grid size-40 place-items-center rounded-full bg-primary/5"><span className="absolute -top-2 right-0 size-11 rounded-full bg-white shadow-sm" /><span className="absolute bottom-4 -left-3 size-7 rounded-full bg-white shadow-sm" /><Plane className="size-16 -rotate-12 text-primary" /></div><h2 className="mt-7 text-2xl font-extrabold">{initial ? "Where would you like to fly?" : "No flights found"}</h2><p className="mt-2 max-w-md text-slate-500">{initial ? "Select your departure airport, destination, and travel date above to find available flights." : "We could not find a flight for this search. Try another date, airport, or clear your filters to see more options."}</p><Button className="mt-6 rounded-xl" onClick={onReset}><Search className="size-4" />{initial ? "Start flight search" : "Modify search"}</Button></section>; }

export default function FlightsPage() {
  const router = useRouter();
  const [form, setForm] = useState({ origin: "", destination: "", departureDate: "" });
  const [tripType, setTripType] = useState<"one-way" | "round-trip">("one-way");
  const [returnDate, setReturnDate] = useState("");
  const [travellerPicker, setTravellerPicker] = useState(false);
  const [passengers, setPassengers] = useState({ adults: 1, children: 0, infants: 0, cabin: "E" });
  const [airports, setAirports] = useState<Airport[]>([]);
  const [focus, setFocus] = useState<"origin" | "destination" | null>(null);
  const [result, setResult] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<Filters>({ search: "", nonStop: false, refundable: false, airlines: [], maxFare: 0 });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [priceFlight, setPriceFlight] = useState<Flight | null>(null);
  const [priceLoading, setPriceLoading] = useState(false);
  const [options, setOptions] = useState<Flight[]>([]);
  const [pricingTui, setPricingTui] = useState("");
  const [smartPricingTui, setSmartPricingTui] = useState("");
  const [fareServices, setFareServices] = useState({ baggage: [] as string[], flexibility: [] as string[], seatMeal: [] as string[] });
  const [roundSelection, setRoundSelection] = useState<{ onward?: Flight; returning?: Flight }>({});
  const [mobileRoundTab, setMobileRoundTab] = useState<"onward" | "return">("onward");
  const restored = useRef(false);

  // A TUI URL is a restored search. Set its loading state before the browser paints,
  // so the initial empty-search illustration never flashes during navigation.
  useLayoutEffect(() => {
    const tui = new URLSearchParams(window.location.search).get("tui");
    if (!tui) return;

    setLoading(true);
    const cached = sessionStorage.getItem(`voibee-flight:${tui}`);
    if (!cached) return;

    try {
      const saved = JSON.parse(cached) as { result: unknown; form?: typeof form; tripType?: "one-way" | "round-trip"; returnDate?: string };
      setResult(saved.result);
      if (saved.form) setForm(saved.form);
      if (saved.tripType) setTripType(saved.tripType);
      if (saved.returnDate) setReturnDate(saved.returnDate);
    } catch {
      sessionStorage.removeItem(`voibee-flight:${tui}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { portalFlightFetch("/api/storefront/flights/airports").then((response) => response.json()).then((payload) => { const raw = String(payload?.data?.text || ""); let source: unknown = raw; try { source = JSON.parse(raw); } catch { /* csv source */ } const records = Array.isArray((source as { Airports?: unknown[] })?.Airports) ? (source as { Airports: Flight[] }).Airports : raw.split(/\r?\n/).map((line) => ({ Code: line.match(/\b[A-Z]{3}\b/)?.[0], Name: line })); setAirports(records.map((item) => { const record = item as Flight; const code = String(record.Code || "").toUpperCase(); const city = String(record.CityName || record.City || record.Name || code); const name = String(record.AirportName || record.Name || city); return /^[A-Z]{3}$/.test(code) ? { code, city, name } : null; }).filter((item): item is Airport => Boolean(item))); }).catch(() => undefined); }, []);
  useEffect(() => { const query = new URLSearchParams(window.location.search); const tui = query.get("tui"); const from = query.get("from") || ""; const to = query.get("to") || ""; const date = query.get("date") || ""; const savedReturnDate = query.get("returnDate") || ""; const savedTripType = query.get("tripType"); if (from || to || date) setForm({ origin: from, destination: to, departureDate: date }); if (savedTripType === "round-trip") setTripType("round-trip"); if (savedReturnDate) setReturnDate(savedReturnDate); if (!tui || restored.current) return; restored.current = true; const cached = sessionStorage.getItem(`voibee-flight:${tui}`); if (cached) { const saved = JSON.parse(cached) as { result: unknown; form?: typeof form; tripType?: "one-way" | "round-trip"; returnDate?: string }; setResult(saved.result); if (saved.form) setForm(saved.form); if (saved.tripType) setTripType(saved.tripType); if (saved.returnDate) setReturnDate(saved.returnDate); return; } setLoading(true); portalFlightFetch("/api/storefront/flights/get-exp-search", { method: "POST", body: JSON.stringify({ TUI: tui }) }).then((response) => response.json()).then((payload) => { if (!payload.success) throw new Error(payload.message || "Unable to restore flight search"); setResult(payload.data); }).catch((reason) => setError(reason instanceof Error ? reason.message : "Unable to restore flight search")).finally(() => setLoading(false)); }, []);

  const selectedAirport = (field: "origin" | "destination") => airports.find((airport) => airport.code === form[field]);
  const airportInput = (field: "origin" | "destination", label: string) => { const selected = selectedAirport(field); const list = airports.filter((airport) => `${airport.code} ${airport.city} ${airport.name}`.toLowerCase().includes(form[field].toLowerCase())).slice(0, 7); return <div className="relative min-h-27 border-b px-5 py-4 last:border-0 lg:border-b-0 lg:border-r"><label className="text-sm font-medium text-slate-500">{label}</label>{selected && focus !== field ? <button type="button" className="mt-1 block text-left" onClick={() => setFocus(field)}><b className="block text-2xl leading-none sm:text-3xl">{selected.city}</b><span className="mt-2 block text-sm text-slate-600">{selected.code}, {selected.name}</span></button> : <Input autoFocus={focus === field} required placeholder="Airport" value={form[field]} className="mt-2 h-auto border-0 p-0 text-xl font-extrabold uppercase shadow-none focus-visible:ring-0" onFocus={() => setFocus(field)} onChange={(event) => setForm({ ...form, [field]: event.target.value.toUpperCase() })} />}{focus === field && list.length ? <div className="absolute inset-x-0 top-full z-40 mt-2 overflow-hidden rounded-2xl border bg-white py-1 shadow-2xl">{list.map((airport) => <button type="button" key={airport.code} className="block w-full px-5 py-3 text-left hover:bg-primary/5" onMouseDown={(event) => event.preventDefault()} onClick={() => { setForm({ ...form, [field]: airport.code }); setFocus(null); }}><b className="block">{airport.city}</b><span className="text-sm text-slate-500">{airport.code}, {airport.name}</span></button>)}</div> : null}</div>; };
  async function runSearch(searchForm: typeof form) { setFocus(null); setLoading(true); setError(null); setResult(null); setFilters({ search: "", nonStop: false, refundable: false, airlines: [], maxFare: 0 }); try { const isRoundTrip = tripType === "round-trip"; if (isRoundTrip && (!returnDate || returnDate < searchForm.departureDate)) throw new Error("Choose a return date on or after your departure date."); const response = await portalFlightFetch("/api/storefront/flights/search", { method: "POST", body: JSON.stringify({ FareType: isRoundTrip ? "RT" : "ON", ADT: passengers.adults, CHD: passengers.children, INF: passengers.infants, Cabin: passengers.cabin, Source: isRoundTrip ? "LV" : "CF", Mode: "AS", Trips: [{ From: searchForm.origin, To: searchForm.destination, ReturnDate: isRoundTrip ? returnDate : "", OnwardDate: searchForm.departureDate, TUI: "" }], Parameters: { Airlines: "", GroupType: "", Refundable: "", IsDirect: false, IsStudentFare: false, IsNearbyAirport: true, IsExtendedSearch: "false" } }) }); const payload = await response.json(); if (!response.ok || !payload.success) throw new Error(payload.message || "Flight search failed"); setResult(payload.data); if (payload.data?.TUI) { sessionStorage.setItem(`voibee-flight:${payload.data.TUI}`, JSON.stringify({ result: payload.data, form: searchForm, tripType, returnDate })); window.history.replaceState(null, "", `${window.location.pathname}?tui=${encodeURIComponent(payload.data.TUI)}&from=${encodeURIComponent(searchForm.origin)}&to=${encodeURIComponent(searchForm.destination)}&date=${encodeURIComponent(searchForm.departureDate)}${isRoundTrip ? `&returnDate=${encodeURIComponent(returnDate)}&tripType=round-trip` : ""}`); } } catch (reason) { setError(reason instanceof Error ? reason.message : "Flight search failed"); } finally { setLoading(false); } }
  function search(event: React.FormEvent) { event.preventDefault(); void runSearch(form); }
  async function viewPrice(flight: Flight, pairedFlight?: Flight) {
    setPriceFlight(flight);
    setOptions([]);
    setPricingTui("");
    setSmartPricingTui("");
    setFareServices({ baggage: [], flexibility: [], seatMeal: [] });
    setPriceLoading(true);
    try {
      const searchTui = String((result as Flight | null)?.TUI || "");
      const selectedFlights = pairedFlight ? [flight, pairedFlight] : [flight];
      const first = await portalFlightFetch("/api/storefront/flights/smart-pricer", { method: "POST", body: JSON.stringify({ Trips: selectedFlights.map((item, order) => ({ Amount: fare(item), Index: String(val(item, "Index") || ""), OrderID: order + 1, TUI: searchTui })), Mode: "SS", Source: pairedFlight ? "LV" : "SF", TripType: pairedFlight ? "RT" : "ON" }) }).then((response) => response.json());
      const final = first.success ? await portalFlightFetch("/api/storefront/flights/get-s-pricer", { method: "POST", body: JSON.stringify({ TUI: first.data.TUI }) }).then((response) => response.json()) : null;
      if (final?.success) {
        const liveTui = String(final.data?.TUI || first.data?.TUI || "");
        const pricedTui = String(first.data?.TUI || "");
        setPricingTui(liveTui);
        setSmartPricingTui(pricedTui);
        sessionStorage.setItem(`voibee-flight-pricing:${liveTui}`, JSON.stringify(final.data));
        setOptions(getFlights(final.data));
        const fareRequest = { Trips: selectedFlights.map((item, order) => ({ Amount: fare(item), Index: "", OrderID: order + 1, TUI: pricedTui })), Mode: "SY", Source: pairedFlight ? "LV" : "SF", TripType: pairedFlight ? "RT" : "ON" };
        const [ssrResponse, rulesResponse] = await Promise.allSettled([
          portalFlightFetch("/api/storefront/flights/ssr", { method: "POST", body: JSON.stringify({ PaidSSR: false, Source: pairedFlight ? "LV" : "SF", FareType: "N", Trips: fareRequest.Trips }) }).then((response) => response.json()),
          portalFlightFetch("/api/storefront/flights/fare-rule", { method: "POST", body: JSON.stringify(fareRequest) }).then((response) => response.json()),
        ]);
        const ssrData = ssrResponse.status === "fulfilled" && ssrResponse.value?.success ? ssrResponse.value.data : null;
        const rulesData = rulesResponse.status === "fulfilled" && rulesResponse.value?.success ? rulesResponse.value.data : null;
        setFareServices({ baggage: serviceText(ssrData, /bag|baggage/i), flexibility: serviceText(rulesData, /cancel|refund|change|date/i), seatMeal: serviceText(ssrData, /seat|meal/i) });
      } else {
        setOptions([flight]);
      }
    } catch {
      setOptions([flight]);
    } finally {
      setPriceLoading(false);
    }
  }

  const flights = getFlights(result);
  const currency = String((result as Flight | null)?.CurrencyCode || "INR");
  const visible = useMemo(() => flights.filter((flight) => { const stops = Number(val(flight, "Stops", "Hops") || 0); const isRefundable = String(val(flight, "Refundable") || "").toUpperCase() === "Y"; return (!filters.search || carrier(flight).toLowerCase().includes(filters.search.toLowerCase())) && (!filters.nonStop || stops === 0) && (!filters.refundable || isRefundable) && (!filters.airlines.length || filters.airlines.includes(carrier(flight))) && (!filters.maxFare || fare(flight) <= filters.maxFare); }).sort((a, b) => fare(a) - fare(b)), [flights, filters]);
  const selectDate = (departureDate: string) => { if (!form.origin || !form.destination || departureDate === form.departureDate || loading) return; const nextForm = { ...form, departureDate }; setForm(nextForm); void runSearch(nextForm); };
  const changeDay = (days: number) => { const date = new Date(`${form.departureDate}T12:00:00`); date.setDate(date.getDate() + days); selectDate(date.toISOString().slice(0, 10)); };
  const searched = result !== null;
  const isRoundTrip = tripType === "round-trip";
  const onwardFlights = isRoundTrip ? visible.filter((flight) => String(val(flight, "From") || "").toUpperCase() === form.origin.toUpperCase()) : visible;
  const returnFlights = isRoundTrip ? visible.filter((flight) => String(val(flight, "From") || "").toUpperCase() === form.destination.toUpperCase()) : [];
  const roundTotal = fare(roundSelection.onward || {}) + fare(roundSelection.returning || {});
  const roundTripResults = <div className="space-y-6">
    <div className="grid grid-cols-2 rounded-xl border bg-white p-1 lg:hidden" role="tablist" aria-label="Round trip flights">
      <button type="button" role="tab" aria-selected={mobileRoundTab === "onward"} onClick={() => setMobileRoundTab("onward")} className={`rounded-lg px-3 py-2.5 text-sm font-bold ${mobileRoundTab === "onward" ? "bg-primary text-white shadow-sm" : "text-slate-600"}`}>Onward</button>
      <button type="button" role="tab" aria-selected={mobileRoundTab === "return"} onClick={() => setMobileRoundTab("return")} className={`rounded-lg px-3 py-2.5 text-sm font-bold ${mobileRoundTab === "return" ? "bg-primary text-white shadow-sm" : "text-slate-600"}`}>Return</button>
    </div>
    <div className="lg:hidden">
      {mobileRoundTab === "onward" ? <RoundTripColumn title={`Onward · ${form.origin} to ${form.destination}`} flights={onwardFlights} currency={currency} selected={roundSelection.onward} actionLabel="Select onward" onSelect={(flight) => { setRoundSelection((current) => ({ ...current, onward: flight })); setMobileRoundTab("return"); }} /> : <RoundTripColumn title={`Return · ${form.destination} to ${form.origin}`} flights={returnFlights} currency={currency} selected={roundSelection.returning} actionLabel="Select return" onSelect={(flight) => setRoundSelection((current) => ({ ...current, returning: flight }))} />}
    </div>
    <div className="hidden min-w-0 gap-5 lg:grid lg:grid-cols-2">
      <RoundTripColumn title={`Onward · ${form.origin} to ${form.destination}`} flights={onwardFlights} currency={currency} selected={roundSelection.onward} actionLabel="Select onward" onSelect={(flight) => setRoundSelection((current) => ({ ...current, onward: flight }))} />
      <RoundTripColumn title={`Return · ${form.destination} to ${form.origin}`} flights={returnFlights} currency={currency} selected={roundSelection.returning} actionLabel="Select return" onSelect={(flight) => setRoundSelection((current) => ({ ...current, returning: flight }))} />
    </div>
    {roundSelection.onward && roundSelection.returning ? <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-primary/30 bg-white p-5 shadow-sm"><div><p className="text-sm font-semibold text-primary">Selected round trip</p><p className="text-2xl font-extrabold">{currency} {roundTotal.toLocaleString("en-IN")}</p><p className="text-xs text-slate-500">Onward + return fare per traveller</p></div><Button className="rounded-xl" onClick={() => void viewPrice(roundSelection.onward!, roundSelection.returning!)}>View total fare</Button></div> : null}
  </div>;
  const startBooking = () => {
    if (!priceFlight) return;
    const tui = pricingTui;
    const index = String(val(priceFlight, "Index") || "");
    const amount = fare(priceFlight);
    if (!tui) return;
    setPriceFlight(null);
    router.push(`/flights/booking?tui=${encodeURIComponent(tui)}&smartTui=${encodeURIComponent(smartPricingTui)}&index=${encodeURIComponent(index)}&amount=${encodeURIComponent(String(amount))}&source=${isRoundTrip ? "LV" : "SF"}&adults=${passengers.adults}&children=${passengers.children}&infants=${passengers.infants}`);
  };

  return <main className="flights-page min-h-screen bg-[#f7f8fc] pb-14" onClick={() => setFocus(null)} onClickCapture={(event) => {
    const button = (event.target as HTMLElement).closest("button");
    if (button?.textContent?.trim() === "Book now") {
      event.preventDefault();
      event.stopPropagation();
      startBooking();
    }
  }}>
    <section className="bg-[linear-gradient(110deg,#0f4f8b,#0c376d)] px-5 pb-8 pt-12 text-white"><div className="mx-auto max-w-7xl lg:px-8"><p className="text-sm font-semibold uppercase tracking-[.18em] text-white/70">Voibee Flights</p><div className="mt-2 flex flex-wrap items-center justify-between gap-4"><h1 className="text-3xl font-extrabold">Find your perfect flight</h1><div role="radiogroup" aria-label="Trip type" className="flex rounded-full bg-white/15 p-1 text-sm font-semibold backdrop-blur"><button type="button" role="radio" aria-checked={tripType === "one-way"} onClick={() => setTripType("one-way")} className={`flex items-center gap-2 rounded-full px-4 py-2 transition ${tripType === "one-way" ? "bg-white text-slate-900 shadow" : "text-white hover:bg-white/10"}`}><span className={`size-4 rounded-full border-2 ${tripType === "one-way" ? "border-blue-500 bg-blue-500 ring-2 ring-white ring-offset-1 ring-offset-blue-500" : "border-white"}`} />One Way</button><button type="button" role="radio" aria-checked={tripType === "round-trip"} onClick={() => setTripType("round-trip")} className={`flex items-center gap-2 rounded-full px-4 py-2 transition ${tripType === "round-trip" ? "bg-white text-slate-900 shadow" : "text-white hover:bg-white/10"}`}><span className={`size-4 rounded-full border-2 ${tripType === "round-trip" ? "border-blue-500 bg-blue-500 ring-2 ring-white ring-offset-1 ring-offset-blue-500" : "border-white"}`} />Round Trip</button></div></div><form onSubmit={search} onClick={(event) => event.stopPropagation()} className={`mt-7 grid overflow-visible rounded-2xl bg-white text-slate-900 shadow-xl ${tripType === "round-trip" ? "lg:grid-cols-[1fr_1fr_.78fr_.78fr_.78fr_200px]" : "lg:grid-cols-[1fr_1fr_.78fr.78fr_200px]"}`}>{airportInput("origin", "From")}{airportInput("destination", "To")}<div className="min-h-27 border-b px-5 py-4 lg:border-b-0 lg:border-r"><label className="text-sm font-medium text-slate-500">Departure</label><div className="mt-1 flex items-center gap-2"><CalendarDays className="size-5 text-primary" /><Input required type="date" value={form.departureDate} className="h-auto border-0 bg-transparent p-0 text-xl font-extrabold shadow-none focus-visible:ring-0 [color-scheme:light]" onChange={(event) => setForm({ ...form, departureDate: event.target.value })} /></div></div>{tripType === "round-trip" ? <div className="min-h-27 border-b px-5 py-4 lg:border-b-0 lg:border-r"><label className="text-sm font-medium text-slate-500">Return</label><div className="mt-1 flex items-center gap-2"><CalendarDays className="size-5 text-primary" /><Input required type="date" min={form.departureDate} value={returnDate} className="h-auto border-0 bg-transparent p-0 text-xl font-extrabold shadow-none focus-visible:ring-0 [color-scheme:light]" onChange={(event) => setReturnDate(event.target.value)} /></div></div> : null}

     <button type="button" onClick={() => setTravellerPicker(true)} className="min-h-27 border-b px-5 py-4 text-left text-slate-900 transition hover:bg-primary/5 lg:border-b-0 lg:border-r"><span className="block text-sm font-medium text-slate-500">Travellers & Class</span><b className="mt-1 block text-lg">{passengers.adults + passengers.children + passengers.infants} Traveller{passengers.adults + passengers.children + passengers.infants === 1 ? "" : "s"}</b><span className="mt-1 block text-sm text-slate-600">{({ E: "Economy", PE: "Premium Economy", B: "Business", F: "First Class" } as Record<string, string>)[passengers.cabin]}</span></button><Button className="m-3 min-h-15 self-center rounded-2xl text-base" disabled={loading}>{loading ? "Searching…" : <><Search className="size-5" />Search</>}</Button></form>{travellerPicker ? <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/45 p-4" onClick={() => setTravellerPicker(false)}><div className="w-full max-w-md rounded-3xl bg-white p-6 text-slate-900 shadow-2xl" onClick={(event) => event.stopPropagation()}><h2 className="text-xl font-extrabold text-primary">Travellers & Class</h2>{([['adults','Adults (Above 12 Years)',1],['children','Children (2–12 Years)',0],['infants','Infants (0–23 Months)',0]] as const).map(([key,label,min]) => <div key={key} className="mt-5"><div className="flex justify-between font-semibold text-slate-900"><span>{label}</span><b>{passengers[key]}</b></div><div className="mt-3 flex flex-wrap gap-2">{Array.from({ length: 9 }, (_, i) => i + min).map((count) => <button key={count} type="button" onClick={() => setPassengers({ ...passengers, [key]: count })} className={`grid size-9 place-items-center rounded-lg ${passengers[key] === count ? 'bg-primary text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>{count}</button>)}</div></div>)}<div className="mt-6 space-y-3 border-t border-[#eadcc4] pt-5">{[['E','Economy'],['PE','Premium Economy'],['B','Business'],['F','First Class']].map(([code,label]) => <label key={code} className="flex items-center gap-3 text-slate-800"><input type="radio" checked={passengers.cabin === code} onChange={() => setPassengers({ ...passengers, cabin: code })} className="size-4 accent-primary" />{label}</label>)}</div><Button type="button" className="mt-6 w-full" onClick={() => setTravellerPicker(false)}>Apply</Button></div></div> : null}</div></section>
    {error ? <p className="mx-auto mt-6 max-w-7xl rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-destructive">{error}</p> : null}
    {loading ? <Loading /> : null}
    {!loading && flights.length ? <section className="mx-auto max-w-7xl px-5 py-7"><div className="mb-5"><p className="font-semibold text-primary">{visible.length} of {flights.length} flights found</p><h2 className="text-xl font-bold">{form.origin} <ArrowRight className="inline size-4" /> {form.destination}</h2></div><div className="mb-5 flex items-center gap-2 overflow-auto rounded-xl border bg-white p-2"><CalendarDays className="ml-2 size-4 text-primary" /><button type="button" onClick={() => changeDay(-1)} aria-label="Previous day"><ChevronLeft /></button>{[-1, 0, 1, 2, 3,4,5,6,7].map((offset) => { const date = new Date(`${form.departureDate}T12:00:00`); date.setDate(date.getDate() + offset); const value = date.toISOString().slice(0, 10); return <button type="button" key={value} onClick={() => selectDate(value)} disabled={loading} className={`min-w-24 rounded-lg px-3 py-2 disabled:cursor-wait ${value === form.departureDate ? "bg-primary text-white" : "hover:bg-primary/5"}`}>{dateLabel(value)}</button>; })}<button type="button" onClick={() => changeDay(1)} aria-label="Next day"><ChevronRight /></button></div><div className="grid gap-5 lg:grid-cols-[250px_minmax(0,1fr)]"><div className="hidden lg:block"><FilterPanel filters={filters} setFilters={setFilters} flights={flights} /></div><div className="min-w-0">{isRoundTrip ? roundTripResults : visible.length ? <div className="space-y-3">{visible.map((flight, index) => <FlightCard key={`${String(val(flight, "Index", "FlightNo"))}-${index}`} flight={flight} currency={currency} onView={() => void viewPrice(flight)} />)}</div> : <EmptyResults onReset={() => setFilters({ search: "", nonStop: false, refundable: false, airlines: [], maxFare: 0 })} />}</div></div></section> : null}
    {!loading && !flights.length ? <EmptyResults initial={!searched} onReset={() => { setResult(null); setError(null); setFocus("origin"); }} /> : null}
    {!loading && flights.length ? <button type="button" onClick={() => setFiltersOpen(true)} className="fixed bottom-6 right-5 z-30 grid size-14 place-items-center rounded-full bg-primary text-white shadow-xl lg:hidden" aria-label="Open filters"><Filter className="size-5" /></button> : null}
    {filtersOpen ? <div className="fixed inset-0 z-50 bg-slate-950/45 lg:hidden" onClick={() => setFiltersOpen(false)}><div className="absolute inset-x-0 bottom-0 max-h-[85vh] overflow-auto rounded-t-3xl bg-[#f7f8fc] p-4" onClick={(event) => event.stopPropagation()}><div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-300" /><FilterPanel filters={filters} setFilters={setFilters} flights={flights} onClose={() => setFiltersOpen(false)} /></div></div> : null}
    {priceFlight ? <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/55 p-4"><div className="max-h-[90vh] w-full max-w-5xl overflow-auto rounded-3xl bg-white shadow-2xl"><header className="flex items-start justify-between border-b p-6"><div><h2 className="text-2xl font-extrabold">Flight details & fare options</h2><p className="mt-1 text-slate-500">{carrier(priceFlight)} · {String(val(priceFlight, "FlightNo") || "")} · {time(val(priceFlight, "DepartureTime"))} — {time(val(priceFlight, "ArrivalTime"))}</p></div><button className="rounded-full p-2 hover:bg-slate-100" onClick={() => setPriceFlight(null)} aria-label="Close fare options"><X /></button></header><div className="p-6">{priceLoading ? <div className="grid gap-4 md:grid-cols-3">{[1, 2, 3].map((number) => <div key={number} className="h-72 animate-pulse rounded-2xl border bg-slate-50" />)}</div> : <div className="grid gap-4 md:grid-cols-3">{(options.length ? options : [priceFlight]).slice(0, 3).map((flight, index) => <div key={index} className={`rounded-2xl border p-5 ${index === 0 ? "border-primary ring-1 ring-primary" : "border-slate-200"}`}><p className="text-sm font-semibold text-primary">{index === 0 ? "Best value" : "Fare option"}</p><h3 className="mt-2 text-xl font-bold">{String(val(flight, "FareClass", "FCType") || "Economy")}</h3><p className="mt-2 text-2xl font-extrabold">{currency} {fare(flight).toLocaleString("en-IN")}</p><div className="my-5 space-y-5 text-sm">{[["Baggage", fareServices.baggage], ["Flexibility", fareServices.flexibility], ["Seat & meal", fareServices.seatMeal]].map(([title, details]) => <div key={String(title)}><p className="font-bold text-slate-900">{title}</p>{(details as string[]).length ? (details as string[]).map((detail) => <p key={detail} className="mt-2 text-slate-600"><Check className="mr-2 inline size-4 text-emerald-600" />{detail}</p>) : <p className="mt-2 text-slate-500">Not supplied by the airline for this fare.</p>}</div>)}</div><Button className="w-full" onClick={() => { window.location.href = `/flights/booking?tui=${encodeURIComponent(String((result as Flight)?.TUI || ""))}&index=${encodeURIComponent(String(val(flight, "Index") || ""))}`; }}>Book now</Button></div>)}</div>}</div></div></div> : null}
   
  </main>;
}
