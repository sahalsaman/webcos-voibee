"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Loader2, Minus, Plane, Plus, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { portalFlightFetch } from "@/lib/portal-api-client";
import { Input } from "@/components/ui/input";

type Country = { name: string; phoneCode: string; flag: string };
type TravellerKind = "ADT" | "CHD" | "INF";
type Traveller = { kind: TravellerKind; title: string; firstName: string; lastName: string; dob: string; gender: string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;
const blank = (kind: TravellerKind): Traveller => ({ kind, title: "Mr", firstName: "", lastName: "", dob: "", gender: "M" });
const label: Record<TravellerKind, string> = { ADT: "Adult", CHD: "Child", INF: "Infant" };
const hint: Record<TravellerKind, string> = { ADT: "12 years and above", CHD: "2–12 years", INF: "Under 2 years" };
const money = (amount: unknown) => `INR ${Number(amount || 0).toLocaleString("en-IN")}`;
const mark = <span className="ml-0.5 text-destructive">*</span>;
const countParam = (value: string | null, fallback: number) => { const number = Number(value); return Number.isInteger(number) && number >= 0 ? number : fallback; };

export default function FlightBookingPage() {
  const router = useRouter();
  const query = useSearchParams();
  const tui = query.get("tui") || "";
  const smartTui = query.get("smartTui") || "";
  const index = query.get("index") || "";
  const source = query.get("source") === "LV" ? "LV" : "SF";
  const requestedAmount = Number(query.get("amount") || 0);
  const limits = useMemo(() => ({ ADT: Math.max(1, countParam(query.get("adults"), 1)), CHD: countParam(query.get("children"), 0), INF: countParam(query.get("infants"), 0) }), [query]);
  const [countries, setCountries] = useState<Country[]>([]);
  const [countryCode, setCountryCode] = useState("+91");
  const [travellers, setTravellers] = useState<Traveller[]>([blank("ADT")]);
  const [contact, setContact] = useState({ mobile: "", email: "" });
  const [live, setLive] = useState<Json | null>(null);
  const [selectedJourneys, setSelectedJourneys] = useState<Json[]>([]);
  const [loading, setLoading] = useState(Boolean(tui));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const savedJourneys = sessionStorage.getItem(`voibee-flight-journeys:${tui}`);
      if (savedJourneys) setSelectedJourneys(JSON.parse(savedJourneys) as Json[]);
    } catch { /* journey review falls back to the supplier response */ }
    portalFlightFetch("/api/countries/phone-codes").then((r) => r.ok ? r.json() : null).then((p) => { if (p?.success && Array.isArray(p.data)) setCountries(p.data); }).catch(() => undefined);
    // GetSPricer TUIs are deliberately short-lived.  Keep the verified supplier
    // response from the View price step so the review remains visible on the
    // booking page even if a subsequent refresh reaches an expired TUI.
    let cachedFare: Json | null = null;
    try {
      const saved = sessionStorage.getItem(`voibee-flight-pricing:${tui}`);
      if (saved) {
        cachedFare = JSON.parse(saved) as Json;
        setLive(cachedFare);
        setLoading(false);
      }
    } catch {
      sessionStorage.removeItem(`voibee-flight-pricing:${tui}`);
    }

    // The TUI returned by GetSPricer is the booking TUI, not an input for a
    // second GetSPricer request. Reusing it causes the supplier's "No Data
    // Found" response and previously left this card on its loader.
    if (cachedFare) return;

    const controller = new AbortController();
    const loadLiveFare = async () => {
      if (!tui) throw new Error("No fare reference was supplied. Return to search and choose a flight.");
      const timeout = window.setTimeout(() => controller.abort(), 25000);
      const response = await portalFlightFetch("/api/storefront/flights/get-s-pricer", { method: "POST", body: JSON.stringify({ TUI: tui }), signal: controller.signal }).finally(() => window.clearTimeout(timeout));
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.message || "Unable to verify the live fare. Select View price again.");
      const current = payload.data as Json;
      const supplierMessage = Array.isArray(current?.Msg) ? current.Msg.join(" ") : "";
      if (!current?.TUI || !current?.Trips?.length || /no data/i.test(supplierMessage)) throw new Error(supplierMessage || "This fare is no longer available. Return to search and choose another flight.");
      sessionStorage.setItem(`voibee-flight-pricing:${String(current.TUI || tui)}`, JSON.stringify(current));
      setLive(current);
    };
    loadLiveFare().catch((reason) => {
      // A cached live fare is still sufficient to show the review. The supplier
      // will validate it again when the customer continues.
      if (!cachedFare) setError(reason instanceof Error && reason.name === "AbortError" ? "Fare verification timed out. Please return to search and choose the fare again." : reason instanceof Error ? reason.message : "Unable to load live fare");
    }).finally(() => setLoading(false));
    return () => controller.abort();
  }, [tui]);

  const journey = live?.Trips?.[0]?.Journey?.[0] as Json | undefined;
  const segment = journey?.Segments?.[0] as Json | undefined;
  // Different providers return either a nested Flight/Fares object or put the
  // same fields directly on the first segment/journey.
  const flight = (segment?.Flight || segment || journey) as Json | undefined;
  const reviewJourneys = selectedJourneys.length ? selectedJourneys : flight ? [flight] : [];
  const fares = (segment?.Fares || journey?.Fares || live?.Fares || live?.Fare) as Json | undefined;
  const ptc = fares?.PTCFare?.[0] as Json | undefined;
  const gross = Number(live?.GrossAmount || live?.TotalAmount || journey?.GrossFare || journey?.TotalFare || fares?.GrossFare || fares?.TotalFare || requestedAmount || 0);
  const net = Number(live?.NetAmount || live?.TotalNetAmount || journey?.NetFare || journey?.TotalNetFare || fares?.NetFare || fares?.TotalNetFare || requestedAmount || 0);
  const codes = countries.length ? countries : [{ name: "India", phoneCode: "+91", flag: "🇮🇳" }];
  const count = (kind: TravellerKind) => travellers.filter((person) => person.kind === kind).length;
  const canAdd = (kind: TravellerKind) => count(kind) < limits[kind];
  const add = (kind: TravellerKind) => { if (canAdd(kind)) setTravellers((all) => [...all, blank(kind)]); };
  const remove = (position: number) => setTravellers((all) => {
    const person = all[position];
    if (!person || (person.kind === "ADT" && count("ADT") <= 1)) return all;
    return all.filter((_, index) => index !== position);
  });
  const update = (position: number, key: Exclude<keyof Traveller, "kind">, value: string) => setTravellers((all) => all.map((person, index) => index === position ? { ...person, [key]: value } : person));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (!live || !net) { setError("Live fare is unavailable. Select View price again."); return; }
    const missing = (Object.keys(limits) as TravellerKind[]).find((kind) => count(kind) !== limits[kind]);
    if (missing) { setError(`Please add all ${label[missing].toLowerCase()} travellers selected in your flight search.`); return; }
    setSubmitting(true);
    const departure = String(flight?.DepartureTime || "");
    const itinerary = {
      TUI: String(live.TUI || tui),
      ContactInfo: { Title: "", FName: travellers[0].firstName.trim(), LName: travellers[0].lastName.trim(), Mobile: `${countryCode}${contact.mobile}`, Phone: "", Email: contact.email.trim(), Address: "", CountryCode: "IN", State: "", City: "", PIN: "", GSTCompanyName: "", GSTTIN: "", GSTMobile: "", GSTEmail: "", UpdateProfile: false, IsGuest: false },
      Travellers: travellers.map((person, index) => ({ ID: index + 1, Title: person.title, FName: person.firstName.trim(), LName: person.lastName.trim(), Age: Math.max(new Date(departure || Date.now()).getFullYear() - new Date(`${person.dob}T12:00:00`).getFullYear(), 0), DOB: person.dob, Gender: person.gender, PTC: person.kind, Nationality: "IN", PassportNo: "", PLI: "", PDOE: "", VisaType: "" })),
      PLP: [], SSR: [], CrossSell: [], NetAmount: net, SSRAmount: 0, DeviceID: "", AppVersion: "", CrossSellAmount: 0,
    };
    try {
      const response = await portalFlightFetch("/api/storefront/flights/booking", { method: "POST", body: JSON.stringify({ itinerary }) });
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.message || "Unable to validate fare");
      const transactionId = payload.data?.transactionId || payload.data?.created?.TransactionID;
      if (!transactionId) throw new Error("Supplier did not return a transaction reference");
      const itineraryTui = String(payload.data?.tui || live.TUI || tui);
      const searchTui = String(live.TUI || tui);
      sessionStorage.setItem(`voibee-flight-journeys:${itineraryTui}`, JSON.stringify(reviewJourneys));
      router.push(`/flights/addons?transactionId=${encodeURIComponent(String(transactionId))}&tui=${encodeURIComponent(itineraryTui)}&pricingTui=${encodeURIComponent(smartTui || searchTui)}&index=${encodeURIComponent(index)}&source=${source}&amount=${net}`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to validate fare"); } finally { setSubmitting(false); }
  }

  return <main className="min-h-screen bg-[#f4f7fb] px-5 py-9 text-slate-900"><div className="mx-auto max-w-6xl"><Link href="/flights" className="inline-flex items-center gap-2 text-sm font-semibold text-primary"><ArrowLeft className="size-4" />Back to search</Link><div className="mt-5 grid gap-6 lg:grid-cols-[1fr_300px]"><form onSubmit={submit} className="space-y-5">
    <section className="rounded-2xl border bg-white p-6 shadow-sm"><p className="text-sm font-bold text-primary">Review your flight{reviewJourneys.length > 1 ? "s" : ""}</p>{loading && !live ? <div className="mt-4 h-32 animate-pulse rounded-xl bg-slate-100" /> : <JourneyReview journeys={reviewJourneys} fallback={flight} />}</section>
    <section className="rounded-2xl border bg-white p-6 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-4"><div><h1 className="text-xl font-extrabold">Traveller details</h1><p className="text-sm text-slate-500">Add every passenger selected in your flight search.</p></div><div className="flex flex-wrap gap-2">{canAdd("ADT") ? <Button type="button" variant="outline" className="border-primary/25 bg-primary/5 text-primary hover:bg-primary/10" onClick={() => add("ADT")}><Plus className="size-4" />Add adult</Button> : null}{limits.CHD > 0 && canAdd("CHD") ? <Button type="button" variant="outline" className="border-primary/25 bg-primary/5 text-primary hover:bg-primary/10" onClick={() => add("CHD")}><Plus className="size-4" />Add child</Button> : null}{limits.INF > 0 && canAdd("INF") ? <Button type="button" variant="outline" className="border-primary/25 bg-primary/5 text-primary hover:bg-primary/10" onClick={() => add("INF")}><Plus className="size-4" />Add infant</Button> : null}</div></div><div className="mt-4 flex flex-wrap gap-2 rounded-xl bg-primary/5 p-3 text-sm"><Users className="mt-0.5 size-4 text-primary" />{(Object.keys(limits) as TravellerKind[]).map((kind) => <span key={kind} className={`rounded-full px-3 py-1 font-semibold ${count(kind) === limits[kind] ? "bg-primary text-white" : "bg-white text-slate-700 ring-1 ring-primary/20"}`}>{label[kind]} {count(kind)}/{limits[kind]}</span>)}</div><div className="mt-5 space-y-5">{travellers.map((person, index) => <TravellerCard key={`${person.kind}-${index}`} person={person} index={index} serial={travellers.slice(0, index + 1).filter((item) => item.kind === person.kind).length} removable={!(person.kind === "ADT" && count("ADT") <= 1)} onRemove={remove} onUpdate={update} />)}</div></section>
    <section className="rounded-2xl border bg-white p-6 shadow-sm"><h2 className="text-xl font-bold">Contact information</h2><div className="mt-4 grid gap-4 sm:grid-cols-2"><div><label className="text-sm font-semibold">Mobile number{mark}</label><div className="mt-1 flex h-10 rounded-md border bg-white px-3"><select value={countryCode} onChange={(event) => setCountryCode(event.target.value)} className="mr-2 max-w-36 border-r bg-transparent pr-2 text-sm font-semibold outline-none">{codes.map((country) => <option key={`${country.name}-${country.phoneCode}`} value={country.phoneCode}>{country.flag} {country.phoneCode}</option>)}</select><input required inputMode="numeric" value={contact.mobile} onChange={(event) => setContact({ ...contact, mobile: event.target.value.replace(/\D/g, "").slice(0, 15) })} className="min-w-0 flex-1 outline-none" placeholder="Mobile number" /></div></div><div><label className="text-sm font-semibold">Email address{mark}</label><Input required type="email" value={contact.email} onChange={(event) => setContact({ ...contact, email: event.target.value })} className="mt-1" /></div></div></section>
    {error ? <p className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{error}</p> : null}<Button type="submit" className="w-full" disabled={loading || submitting || !live || !net}>{submitting ? <><Loader2 className="size-4 animate-spin" />Validating fare…</> : <>Validate fare & continue <ArrowRight className="size-4" /></>}</Button>
  </form><aside className="h-fit rounded-2xl border bg-white p-5 shadow-sm lg:sticky lg:top-5"><h2 className="font-bold">Fare summary</h2><div className="mt-4 space-y-3 border-y py-4 text-sm"><div className="flex justify-between"><span>Travellers</span><b>{travellers.length}</b></div><div className="flex justify-between"><span>Base fare</span><b>{money(fares?.TotalBaseFare || ptc?.Fare)}</b></div><div className="flex justify-between"><span>Taxes</span><b>{money(fares?.TotalTax || ptc?.Tax)}</b></div></div><div className="mt-4 flex justify-between font-extrabold"><span>Total</span><span>{money(gross)}</span></div><p className="mt-2 text-xs text-slate-500">Supplier net fare: {money(net)}</p><div className="mt-5 rounded-xl bg-primary/5 p-3 text-xs text-slate-600"><ShieldCheck className="mr-1 inline size-4 text-primary" />Fare is revalidated before seats are held.</div></aside></div></div></main>;
}

function TravellerCard({ person, index, serial, removable, onRemove, onUpdate }: { person: Traveller; index: number; serial: number; removable: boolean; onRemove: (index: number) => void; onUpdate: (index: number, key: Exclude<keyof Traveller, "kind">, value: string) => void }) {
  return <div className="rounded-xl border bg-slate-50 p-4"><div className="mb-4 flex items-center justify-between"><div><b>{label[person.kind]} {serial > 1 ? serial : ""}</b><p className="text-xs text-slate-500">{hint[person.kind]}</p></div>{removable ? <button type="button" onClick={() => onRemove(index)} className="inline-flex items-center rounded-lg px-2 py-1 text-sm font-semibold text-destructive transition hover:bg-destructive/10"><Minus className="mr-1 size-4" />Remove</button> : null}</div><div className="grid gap-4 sm:grid-cols-2"><div><label className="text-sm font-semibold">Title{mark}</label><select value={person.title} onChange={(event) => onUpdate(index, "title", event.target.value)} className="mt-1 h-10 w-full rounded-md border bg-white px-3 text-sm"><option>Mr</option><option>Ms</option><option>Mrs</option></select></div><div><label className="text-sm font-semibold">Gender{mark}</label><select value={person.gender} onChange={(event) => onUpdate(index, "gender", event.target.value)} className="mt-1 h-10 w-full rounded-md border bg-white px-3 text-sm"><option value="M">Male</option><option value="F">Female</option></select></div><div><label className="text-sm font-semibold">First name{mark}</label><Input required value={person.firstName} onChange={(event) => onUpdate(index, "firstName", event.target.value)} className="mt-1" /></div><div><label className="text-sm font-semibold">Last name{mark}</label><Input required value={person.lastName} onChange={(event) => onUpdate(index, "lastName", event.target.value)} className="mt-1" /></div><div><label className="text-sm font-semibold">Date of birth{mark}</label><Input required type="date" value={person.dob} onChange={(event) => onUpdate(index, "dob", event.target.value)} className="mt-1" /></div></div></div>;
}

function JourneyReview({ journeys, fallback }: { journeys: Json[]; fallback?: Json }) {
  const routes = journeys.length ? journeys : fallback ? [fallback] : [];
  return <div className="mt-4 space-y-3">{routes.map((item, index) => <div key={`${String(item.Index || item.FlightNo || index)}-${index}`} className="rounded-xl border border-primary/10 bg-slate-50 p-4"><div className="flex gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Plane className="size-5" /></span><div className="min-w-0"><p className="text-xs font-bold uppercase tracking-wide text-primary">Flight {index + 1}</p><b>{String(item.Airline || item.AirlineName || item.Provider || "Selected flight").split("|")[0]} {String(item.FlightNo || item.Number || "")}</b><p className="mt-1 text-sm text-slate-500">{String(item.DepartureCode || item.From || "Departure")} → {String(item.ArrivalCode || item.To || "Arrival")} · {String(item.Duration || "Fare details verified")}</p></div></div></div>)}</div>;
}
