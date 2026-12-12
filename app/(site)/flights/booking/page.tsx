"use client";

import Link from "next/link";
import { useTravelerContact, splitPhone } from "@/lib/use-traveler-contact";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Minus, Plus, ShieldCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { JourneyDetails, JourneyTabs, journeyTabs } from "@/components/flight/journey-tabs";
import { CheckoutSteps as Steps } from "@/components/flight/checkout-steps";
import { useStoredCheckout } from "@/components/flight/use-stored-checkout";
import { portalFlightFetch } from "@/lib/portal-api-client";
import { readBookingDraft } from "@/lib/package-flight";
import { checkoutCurrency, checkoutJourneys, checkoutNetAmount, mergeTravelChecklists, money, NATIONALITY_CODES, saveCheckout, supplierFeatures, VISA_TYPES, type TravelChecklist, type CheckoutTraveller, type FlightCheckout } from "@/lib/flight-checkout";

type Country = { name: string; phoneCode: string; flag: string };
type TravellerKind = CheckoutTraveller["kind"];
const blank = (kind: TravellerKind): Omit<CheckoutTraveller, "id"> => ({ kind, title: kind === "ADT" ? "Mr" : "Mstr", firstName: "", lastName: "", dob: "", gender: "M" });
const label: Record<TravellerKind, string> = { ADT: "Adult", CHD: "Child", INF: "Infant" };
const hint: Record<TravellerKind, string> = { ADT: "12 years and above", CHD: "2–12 years", INF: "Under 2 years" };
const titles: Record<TravellerKind, string[]> = { ADT: ["Mr", "Ms", "Mrs"], CHD: ["Mstr", "Miss"], INF: ["Mstr", "Miss"] };
const mark = <span className="ml-0.5 text-destructive">*</span>;

export default function FlightBookingPage() {
  const query = useSearchParams();
  const { checkout, ready } = useStoredCheckout(query.get("checkout"));
  if (!ready) return <main className="min-h-screen bg-[#f4f7fb] px-5 py-10"><div className="mx-auto h-96 max-w-6xl animate-pulse rounded-2xl bg-white" /></main>;
  if (!checkout) return <main className="min-h-screen bg-[#f4f7fb] px-5 py-16 text-center"><h1 className="text-2xl font-extrabold">This fare has expired</h1><p className="mt-2 text-slate-500">Live fares are held only for a short time. Search again and choose your flights.</p><Button asChild className="mt-6"><Link href="/flights">Search flights</Link></Button></main>;
  return <BookingForm key={checkout.id} checkout={checkout} />;
}

const travellersFor = (checkout: FlightCheckout) => checkout.travellers?.length
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  ? checkout.travellers.map(({ id, ...person }) => person)
  : [...Array.from({ length: Math.max(checkout.pax.adults, 1) }, () => blank("ADT")), ...Array.from({ length: checkout.pax.children }, () => blank("CHD")), ...Array.from({ length: checkout.pax.infants }, () => blank("INF"))];

// One GetTravelCheckList call per priced TUI (React dev re-runs effects).
const checklistCalls = new Map<string, Promise<unknown>>();
function travelChecklist(tui: string) {
  const existing = checklistCalls.get(tui);
  if (existing) return existing;
  const call = portalFlightFetch("/api/storefront/flights/travel-checklist", { method: "POST", body: JSON.stringify({ TUI: tui }) })
    .then((response) => response.json()).then((payload) => payload?.success ? payload.data : null).catch(() => null);
  call.then((data) => { if (!data) checklistCalls.delete(tui); });
  checklistCalls.set(tui, call);
  return call;
}

function BookingForm({ checkout }: { checkout: FlightCheckout }) {
  const router = useRouter();
  const ready = true;
  const [activeJourney, setActiveJourney] = useState(0);
  const [countries, setCountries] = useState<Country[]>([]);
  const [contact, setContact] = useState({ countryCode: "+91", mobile: "", email: "", address: "", city: "", state: "", pin: "", gstCompany: "", gstNumber: "", gstMobile: "", gstEmail: "", ...checkout.contact });
  // Signed-in travellers: prefill mobile and email from their account when still empty.
  useTravelerContact((account) => { const phone = splitPhone(account.phone); setContact((current) => ({ ...current, email: current.email || account.email, ...(current.mobile || !phone.number ? {} : { countryCode: phone.code, mobile: phone.number }) })); });
  // Package mode: the package booking already has the lead traveller's contact
  // (adjusted during render once the checkout is known, not in an effect).
  const [prefilledPackage, setPrefilledPackage] = useState("");
  if (checkout?.packageSlug && prefilledPackage !== checkout.packageSlug) {
    setPrefilledPackage(checkout.packageSlug);
    const draft = typeof window === "undefined" ? null : readBookingDraft();
    if (draft?.slug === checkout.packageSlug) {
      const phone = splitPhone(draft.mobile || "");
      setContact((current) => ({ ...current, email: current.email || draft.email, ...(current.mobile || !phone.number ? {} : { countryCode: phone.code, mobile: phone.number }) }));
    }
  }
  // WebSettings GSTMandatoryMACFCTYPE: GST details are mandatory for these airline + fare type pairs.
  const gstMandatory = checkout.legs.some((leg) => supplierFeatures(leg, checkout.international).gstMandatory);
  const [travellers, setTravellers] = useState<Array<Omit<CheckoutTraveller, "id">>>(() => travellersFor(checkout));
  const [error, setError] = useState("");
  const [checklist, setChecklist] = useState<TravelChecklist | null>(null);

  // GetTravelCheckList says which traveller documents the airlines need
  // (passport, nationality, visa, PAN…). Ask for those fields only.
  useEffect(() => {
    Promise.all(checkout.legs.map((leg) => travelChecklist(leg.pricingTui)))
      .then((responses) => setChecklist(mergeTravelChecklists(responses.filter(Boolean))));
  }, [checkout.legs]);

  useEffect(() => {
    portalFlightFetch("/api/countries/phone-codes").then((response) => response.ok ? response.json() : null).then((payload) => { if (payload?.success && Array.isArray(payload.data)) setCountries(payload.data); }).catch(() => undefined);
  }, []);

  const journeys = useMemo(() => checkoutJourneys(checkout), [checkout]);
  const journey = journeys[Math.min(activeJourney, Math.max(journeys.length - 1, 0))];
  const limits = { ADT: Math.max(checkout.pax.adults, 1), CHD: checkout.pax.children, INF: checkout.pax.infants };
  const count = (kind: TravellerKind) => travellers.filter((person) => person.kind === kind).length;
  const add = (kind: TravellerKind) => { if (count(kind) < limits[kind]) setTravellers((all) => [...all, blank(kind)]); };
  const remove = (position: number) => setTravellers((all) => all[position]?.kind === "ADT" && count("ADT") <= 1 ? all : all.filter((_, index) => index !== position));
  const update = (position: number, key: keyof Omit<CheckoutTraveller, "id" | "kind">, value: string) => setTravellers((all) => all.map((person, index) => index === position ? { ...person, [key]: value } : person));
  const nationalities = useMemo(() => { let names: Intl.DisplayNames | null = null; try { names = new Intl.DisplayNames(["en"], { type: "region" }); } catch { /* old browser */ } return NATIONALITY_CODES.map((code) => [code, names?.of(code) || code] as const); }, []);
  const codes = countries.length ? countries : [{ name: "India", phoneCode: "+91", flag: "🇮🇳" }];
  const currency = checkoutCurrency(checkout);
  const firstDeparture = journeys[0]?.departure.slice(0, 10) || "";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const missing = (Object.keys(limits) as TravellerKind[]).find((kind) => count(kind) !== limits[kind]);
    if (missing) { setError(`Please add all ${label[missing].toLowerCase()} travellers selected in your flight search.`); return; }
    // Age is checked against the first departure, as airlines do.
    const ageAt = (dob: string) => { const birth = new Date(`${dob}T12:00:00`); const travel = new Date(`${firstDeparture || new Date().toISOString().slice(0, 10)}T12:00:00`); let age = travel.getFullYear() - birth.getFullYear(); if (travel < new Date(travel.getFullYear(), birth.getMonth(), birth.getDate())) age -= 1; return age; };
    const wrongAge = travellers.find((person) => { const age = ageAt(person.dob); return person.kind === "ADT" ? age < 12 : person.kind === "CHD" ? age < 2 || age >= 12 : age >= 2 || age < 0; });
    if (wrongAge) { setError(`${wrongAge.firstName || label[wrongAge.kind]}: date of birth does not match the ${label[wrongAge.kind].toLowerCase()} age (${hint[wrongAge.kind]}) on the travel date.`); return; }
    const lastTravel = journeys[journeys.length - 1]?.arrival.slice(0, 10) || firstDeparture;
    if (checklist?.required.PDOE || checklist?.required.PassportNo) {
      const sixMonths = new Date(`${lastTravel || new Date().toISOString().slice(0, 10)}T12:00:00`); sixMonths.setMonth(sixMonths.getMonth() + 6);
      const expiring = travellers.find((person) => person.passportExpiry && new Date(`${person.passportExpiry}T12:00:00`) < sixMonths);
      if (expiring) { setError(`${expiring.firstName || label[expiring.kind]}: the passport must be valid for at least six months after travel.`); return; }
    }
    const ordered = (["ADT", "CHD", "INF"] as TravellerKind[]).flatMap((kind) => travellers.filter((person) => person.kind === kind));
    const next: FlightCheckout = { ...checkout, travellers: ordered.map((person, index) => ({ ...person, id: index + 1, firstName: person.firstName.trim(), lastName: person.lastName.trim() })), contact: { ...contact, email: contact.email.trim(), address: contact.address.trim(), city: contact.city.trim(), state: contact.state.trim(), pin: contact.pin.trim() } };
    saveCheckout(next);
    router.push(`/flights/addons?checkout=${encodeURIComponent(next.id)}`);
  }

  return <main className="min-h-screen bg-[#f4f7fb] px-4 py-8 text-slate-900 sm:px-5"><div className="mx-auto max-w-6xl">
    <Link href="/flights" className="inline-flex items-center gap-2 text-sm font-semibold text-primary"><ArrowLeft className="size-4" />Back to search</Link>
    <Steps current={1} />
    <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]"><form onSubmit={submit} className="min-w-0 space-y-5">
      <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-6"><h1 className="text-xl font-extrabold">Review your flight{journeys.length > 1 ? "s" : ""}</h1><p className="mb-4 text-sm text-slate-500">{journeys.length > 1 ? "Each tab is one flight in this booking." : "Check the times, baggage and fare rules."}</p>
        {!ready ? <div className="h-48 animate-pulse rounded-xl bg-slate-100" /> : <div className="space-y-4"><JourneyTabs tabs={journeyTabs(journeys)} active={activeJourney} onChange={setActiveJourney} />{journey ? <JourneyDetails journey={journey} /> : null}</div>}
      </section>
      <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-6"><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-xl font-extrabold">Traveller details</h2><p className="text-sm text-slate-500">Enter names exactly as on the government ID.</p></div><div className="flex flex-wrap gap-2">{(["ADT", "CHD", "INF"] as TravellerKind[]).filter((kind) => limits[kind] > 0 && count(kind) < limits[kind]).map((kind) => <Button key={kind} type="button" variant="outline" className="border-primary/25 bg-primary/5 text-primary hover:bg-primary/10" onClick={() => add(kind)}><Plus className="size-4" />Add {label[kind].toLowerCase()}</Button>)}</div></div>
        <div className="mt-4 flex flex-wrap gap-2 rounded-xl bg-primary/5 p-3 text-sm"><Users className="mt-0.5 size-4 text-primary" />{(Object.keys(limits) as TravellerKind[]).filter((kind) => limits[kind] > 0).map((kind) => <span key={kind} className={`rounded-full px-3 py-1 font-semibold ${count(kind) === limits[kind] ? "bg-primary text-white" : "bg-white text-slate-700 ring-1 ring-primary/20"}`}>{label[kind]} {count(kind)}/{limits[kind]}</span>)}</div>
        <div className="mt-5 space-y-4">{travellers.map((person, index) => <div key={index} className="rounded-xl border bg-slate-50 p-4"><div className="mb-4 flex items-center justify-between"><div><b>{label[person.kind]} {travellers.slice(0, index + 1).filter((item) => item.kind === person.kind).length}</b><p className="text-xs text-slate-500">{hint[person.kind]}</p></div>{!(person.kind === "ADT" && count("ADT") <= 1) ? <button type="button" onClick={() => remove(index)} className="inline-flex items-center rounded-lg px-2 py-1 text-sm font-semibold text-destructive hover:bg-destructive/10"><Minus className="mr-1 size-4" />Remove</button> : null}</div>
          <div className="grid gap-4 sm:grid-cols-2"><div><label className="text-sm font-semibold">Title{mark}</label><select value={person.title} onChange={(event) => { update(index, "title", event.target.value); update(index, "gender", ["Ms", "Mrs", "Miss"].includes(event.target.value) ? "F" : "M"); }} className="mt-1 h-10 w-full rounded-md border bg-white px-3 text-sm">{titles[person.kind].map((title) => <option key={title}>{title}</option>)}</select></div><div><label className="text-sm font-semibold">Gender{mark}</label><select value={person.gender} onChange={(event) => update(index, "gender", event.target.value)} className="mt-1 h-10 w-full rounded-md border bg-white px-3 text-sm"><option value="M">Male</option><option value="F">Female</option></select></div><div><label className="text-sm font-semibold">First name{mark}</label><Input required maxLength={40} value={person.firstName} onChange={(event) => update(index, "firstName", event.target.value)} className="mt-1" />{checklist?.nameRules[0]?.firstNameMessage ? <p className="mt-1 text-[11px] leading-4 text-slate-500">{checklist.nameRules[0].firstNameMessage}</p> : null}</div><div><label className="text-sm font-semibold">Last name{mark}</label><Input required maxLength={40} value={person.lastName} onChange={(event) => update(index, "lastName", event.target.value)} className="mt-1" />{checklist?.nameRules[0]?.lastNameMessage ? <p className="mt-1 text-[11px] leading-4 text-slate-500">{checklist.nameRules[0].lastNameMessage}</p> : null}</div><div><label className="text-sm font-semibold">Date of birth{mark}</label><Input required type="date" max={firstDeparture || undefined} value={person.dob} onChange={(event) => update(index, "dob", event.target.value)} className="mt-1" /></div>
            {checklist?.required.Nationality ? <div><label className="text-sm font-semibold">Nationality{mark}</label><select required value={person.nationality || "IN"} onChange={(event) => update(index, "nationality", event.target.value)} className="mt-1 h-10 w-full rounded-md border bg-white px-3 text-sm">{nationalities.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></div> : null}
            {checklist?.required.PassportNo ? <div><label className="text-sm font-semibold">Passport number{mark}</label><Input required maxLength={20} value={person.passportNo || ""} onChange={(event) => update(index, "passportNo", event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} className="mt-1" /></div> : null}
            {checklist?.required.PDOE ? <div><label className="text-sm font-semibold">Passport expiry date{mark}</label><Input required type="date" min={firstDeparture || undefined} value={person.passportExpiry || ""} onChange={(event) => update(index, "passportExpiry", event.target.value)} className="mt-1" /></div> : null}
            {checklist?.required.PDOI ? <div><label className="text-sm font-semibold">Passport issue date{mark}</label><Input required type="date" max={new Date().toISOString().slice(0, 10)} value={person.passportIssue || ""} onChange={(event) => update(index, "passportIssue", event.target.value)} className="mt-1" /></div> : null}
            {checklist?.required.PLI ? <div><label className="text-sm font-semibold">Passport place of issue{mark}</label><Input required maxLength={40} value={person.passportPlace || ""} onChange={(event) => update(index, "passportPlace", event.target.value)} className="mt-1" /></div> : null}
            {checklist?.required.VisaType ? <div><label className="text-sm font-semibold">Visa type{mark}</label><select required value={person.visaType || ""} onChange={(event) => update(index, "visaType", event.target.value)} className="mt-1 h-10 w-full rounded-md border bg-white px-3 text-sm"><option value="" disabled>Select visa type</option>{VISA_TYPES.map((visa) => <option key={visa}>{visa}</option>)}</select></div> : null}
            {checklist?.required.PANNo ? <div><label className="text-sm font-semibold">PAN number{mark}</label><Input required pattern="[A-Z]{5}[0-9]{4}[A-Z]" title="PAN format: ABCDE1234F" maxLength={10} value={person.panNo || ""} onChange={(event) => update(index, "panNo", event.target.value.toUpperCase())} className="mt-1" /></div> : null}
            {checklist?.required.EmigCheck ? <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={person.emigrationCheck === "true"} onChange={(event) => update(index, "emigrationCheck", event.target.checked ? "true" : "false")} className="size-4 accent-primary" />Emigration check required (ECR passport)</label> : null}</div>
        </div>)}</div>
      </section>
      <section className="rounded-2xl border bg-white p-5 shadow-sm sm:p-6"><h2 className="text-xl font-bold">Contact information</h2><p className="text-sm text-slate-500">Your e-ticket and booking updates are sent here.</p><div className="mt-4 grid gap-4 sm:grid-cols-2"><div><label className="text-sm font-semibold">Mobile number{mark}</label><div className="mt-1 flex h-10 rounded-md border bg-white px-3"><select value={contact.countryCode} onChange={(event) => setContact({ ...contact, countryCode: event.target.value })} className="mr-2 max-w-36 border-r bg-transparent pr-2 text-sm font-semibold outline-none">{codes.map((country) => <option key={`${country.name}-${country.phoneCode}`} value={country.phoneCode}>{country.flag} {country.phoneCode}</option>)}</select><input required inputMode="numeric" minLength={6} value={contact.mobile} onChange={(event) => setContact({ ...contact, mobile: event.target.value.replace(/\D/g, "").slice(0, 15) })} className="min-w-0 flex-1 outline-none" placeholder="Mobile number" /></div></div><div><label className="text-sm font-semibold">Email address{mark}</label><Input required type="email" value={contact.email} onChange={(event) => setContact({ ...contact, email: event.target.value })} className="mt-1" /></div>
        <div className="sm:col-span-2"><label htmlFor="contact-address" className="text-sm font-semibold">Address{mark}</label><Input id="contact-address" required maxLength={120} value={contact.address} onChange={(event) => setContact({ ...contact, address: event.target.value })} className="mt-1" placeholder="House / street / area" /></div>
        <div><label htmlFor="contact-city" className="text-sm font-semibold">City{mark}</label><Input id="contact-city" required maxLength={60} value={contact.city} onChange={(event) => setContact({ ...contact, city: event.target.value })} className="mt-1" /></div>
        <div className="grid grid-cols-2 gap-3"><div><label htmlFor="contact-state" className="text-sm font-semibold">State{mark}</label><Input id="contact-state" required maxLength={60} value={contact.state} onChange={(event) => setContact({ ...contact, state: event.target.value })} className="mt-1" /></div><div><label htmlFor="contact-pin" className="text-sm font-semibold">PIN code{mark}</label><Input id="contact-pin" required inputMode="numeric" pattern="[0-9]{6}" title="6-digit PIN code" value={contact.pin} onChange={(event) => setContact({ ...contact, pin: event.target.value.replace(/\D/g, "").slice(0, 6) })} className="mt-1" /></div></div></div>
        {gstMandatory ? <div className="mt-5 border-t pt-5"><h3 className="font-bold">GST details</h3><p className="text-sm text-slate-500">The airline requires GST details for this fare.</p><div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div><label htmlFor="gst-company" className="text-sm font-semibold">Company name{mark}</label><Input id="gst-company" required maxLength={100} value={contact.gstCompany} onChange={(event) => setContact({ ...contact, gstCompany: event.target.value })} className="mt-1" /></div>
          <div><label htmlFor="gst-number" className="text-sm font-semibold">GSTIN{mark}</label><Input id="gst-number" required pattern="[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]" title="15-character GSTIN, e.g. 27AAAPL1234C1Z5" value={contact.gstNumber} onChange={(event) => setContact({ ...contact, gstNumber: event.target.value.toUpperCase().slice(0, 15) })} className="mt-1" /></div>
          <div><label htmlFor="gst-mobile" className="text-sm font-semibold">GST mobile{mark}</label><Input id="gst-mobile" required inputMode="numeric" pattern="[0-9]{10}" title="10-digit mobile number" value={contact.gstMobile} onChange={(event) => setContact({ ...contact, gstMobile: event.target.value.replace(/\D/g, "").slice(0, 10) })} className="mt-1" /></div>
          <div><label htmlFor="gst-email" className="text-sm font-semibold">GST email{mark}</label><Input id="gst-email" required type="email" value={contact.gstEmail} onChange={(event) => setContact({ ...contact, gstEmail: event.target.value })} className="mt-1" /></div>
        </div></div> : null}</section>
      {error ? <p className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{error}</p> : null}
      <Button type="submit" className="h-12 w-full rounded-xl" disabled={!checkout}>Continue to seats, meals & baggage <ArrowRight className="size-4" /></Button>
    </form>
    <aside className="h-fit rounded-2xl border bg-white p-5 shadow-sm lg:sticky lg:top-5"><h2 className="font-bold">Fare summary</h2>
      <div className="mt-4 space-y-3 border-y py-4 text-sm">{journeys.map((item, index) => <button type="button" key={item.key} onClick={() => setActiveJourney(index)} className="flex w-full justify-between gap-3 text-left"><span><span className="block text-xs text-slate-500">{item.label}</span><b>{item.from} → {item.to}</b></span><span className="text-right"><span className="block text-xs text-slate-500">Base {money(item.baseFare, currency)}</span><span className="block text-xs text-slate-500">Taxes {money(item.tax, currency)}</span></span></button>)}<div className="flex justify-between"><span>Travellers</span><b>{checkout ? checkout.pax.adults + checkout.pax.children + checkout.pax.infants : 0}</b></div></div>
      <div className="mt-4 flex justify-between text-lg font-extrabold"><span>Total</span><span>{checkout ? money(checkoutNetAmount(checkout), currency) : "—"}</span></div><p className="mt-1 text-xs text-slate-500">Add-ons are added on the next step.</p>
      <div className="mt-5 rounded-xl bg-primary/5 p-3 text-xs text-slate-600"><ShieldCheck className="mr-1 inline size-4 text-primary" />The fare is revalidated with the airline before your seats are held.</div>
    </aside></div>
  </div></main>;
}

