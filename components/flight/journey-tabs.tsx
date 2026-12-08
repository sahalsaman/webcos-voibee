"use client";

import { ArrowRight, BriefcaseBusiness, Clock3, Luggage, Plane, ReceiptText, RefreshCcw } from "lucide-react";
import { airportCity, airportName, clock, dayLabel, type JourneyView, type SegmentView } from "@/lib/flight-checkout";
import { cn } from "@/lib/utils";

export function AirlineMark({ code, name, className }: { code: string; name: string; className?: string }) {
  return <span className={cn("relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-slate-100 bg-white", className)}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {code ? <img src={`https://images.kiwi.com/airlines/64/${code}.png`} alt={`${name} logo`} className="z-10 size-7 object-contain" onError={(event) => { event.currentTarget.style.display = "none"; }} /> : null}
    <Plane className="absolute size-4 text-primary" />
  </span>;
}

export type JourneyTab = { key: string; label: string; from: string; to: string; caption?: string; done?: boolean };

/** One tab per journey/flight, showing the route so travellers always know which flight they are viewing. */
export function JourneyTabs({ tabs, active, onChange, className }: { tabs: JourneyTab[]; active: number; onChange: (index: number) => void; className?: string }) {
  if (tabs.length <= 1) return null;
  return <div role="tablist" aria-label="Flights in this booking" className={cn("-mx-1 flex gap-2 overflow-x-auto px-1 pb-1", className)}>
    {tabs.map((tab, index) => <button key={tab.key} type="button" role="tab" aria-selected={active === index} onClick={() => onChange(index)} className={cn("min-w-44 shrink-0 rounded-xl border px-4 py-2.5 text-left transition", active === index ? "border-primary bg-primary text-white shadow-sm" : "border-slate-200 bg-white text-slate-700 hover:border-primary/40 hover:bg-primary/5")}>
      <span className={cn("flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wide", active === index ? "text-white/80" : "text-primary")}>{tab.label}{tab.done ? <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] normal-case", active === index ? "bg-white/20" : "bg-emerald-50 text-emerald-700")}>Selected</span> : null}</span>
      <span className="mt-0.5 flex items-center gap-1.5 font-extrabold">{tab.from} <ArrowRight className="size-3.5" /> {tab.to}</span>
      {tab.caption ? <span className={cn("block text-xs", active === index ? "text-white/80" : "text-slate-500")}>{tab.caption}</span> : null}
    </button>)}
  </div>;
}

export const journeyTabs = (journeys: JourneyView[]): JourneyTab[] => journeys.map((journey) => ({ key: journey.key, label: journey.label, from: journey.from, to: journey.to, caption: `${dayLabel(journey.departure)} · ${clock(journey.departure)}` }));

function SegmentRow({ segment }: { segment: SegmentView }) {
  return <div className="grid gap-4 sm:grid-cols-[180px_minmax(0,1fr)]">
    <div className="flex gap-3">
      <AirlineMark code={segment.airlineCode} name={segment.airline} />
      <div className="min-w-0"><p className="font-bold leading-tight">{segment.airline}</p><p className="text-xs text-slate-500">{segment.flightNo}{segment.aircraft ? ` · ${segment.aircraft}` : ""}</p><p className="mt-1 text-xs text-slate-500">{segment.cabin}{segment.fareClass ? ` · Class ${segment.fareClass}` : ""}</p></div>
    </div>
    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-3">
      <div><b className="text-lg">{clock(segment.departure)}</b><p className="text-xs font-semibold text-slate-700">{dayLabel(segment.departure)}</p><p className="mt-1 text-sm font-bold">{segment.from} · {airportCity(segment.fromName)}</p><p className="text-xs text-slate-500">{airportName(segment.fromName)}{segment.departureTerminal ? ` · Terminal ${segment.departureTerminal.replace(/^terminal\s*/i, "")}` : ""}</p></div>
      <div className="min-w-20 pt-1 text-center text-xs text-slate-500"><span className="inline-flex items-center gap-1"><Clock3 className="size-3.5" />{segment.duration || "—"}</span><div className="my-1.5 flex items-center"><span className="h-px flex-1 bg-primary/30" /><Plane className="mx-1 size-3 rotate-45 text-primary" /><span className="h-px flex-1 bg-primary/30" /></div>{segment.hops.length ? `Stops at ${segment.hops.map((hop) => hop.code).join(", ")}` : "Non stop"}</div>
      <div className="text-right"><b className="text-lg">{clock(segment.arrival)}</b><p className="text-xs font-semibold text-slate-700">{dayLabel(segment.arrival)}</p><p className="mt-1 text-sm font-bold">{segment.to} · {airportCity(segment.toName)}</p><p className="text-xs text-slate-500">{airportName(segment.toName)}{segment.arrivalTerminal ? ` · Terminal ${segment.arrivalTerminal.replace(/^terminal\s*/i, "")}` : ""}</p></div>
    </div>
  </div>;
}

/** Full details for one journey: every flight segment, layovers, included baggage and fare rules. */
export function JourneyDetails({ journey, showRules = true }: { journey: JourneyView; showRules?: boolean }) {
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><p className="text-xs font-bold uppercase tracking-wide text-primary">{journey.label}</p><h3 className="flex items-center gap-2 text-lg font-extrabold">{airportCity(journey.fromName) || journey.from} <ArrowRight className="size-4" /> {airportCity(journey.toName) || journey.to}</h3></div>
      <p className="text-sm text-slate-500">{dayLabel(journey.departure)} · {journey.duration} · {journey.stops ? `${journey.stops} stop${journey.stops > 1 ? "s" : ""}` : "Non stop"}</p>
    </div>
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
      {journey.segments.map((segment, index) => <div key={`${segment.fuid}-${index}`}>
        <SegmentRow segment={segment} />
        {journey.layovers[index] ? <p className="my-3 rounded-lg bg-amber-50 px-3 py-2 text-center text-xs font-semibold text-amber-800">Change of plane at {journey.layovers[index].airport}{journey.layovers[index].name ? ` (${journey.layovers[index].name})` : ""}{journey.layovers[index].duration ? ` · ${journey.layovers[index].duration} layover` : ""}</p> : null}
      </div>)}
    </div>
    <div className={cn("grid gap-3", showRules ? "md:grid-cols-2" : "")}>
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
        <p className="flex items-center gap-2 text-sm font-bold"><Luggage className="size-4 text-primary" />Baggage included</p>
        {journey.baggage.length ? <div className="mt-3 space-y-2 text-sm">{journey.baggage.map((bag) => { const covered = journey.segments.filter((item) => bag.fuid.split(",").map((part) => part.trim()).includes(item.fuid)); const segment = covered.length === 1 ? covered[0] : undefined; return <div key={`${bag.fuid}-${bag.ptc}-${bag.raw}`} className="rounded-lg bg-white p-2.5"><p className="text-xs font-semibold text-slate-500">{segment ? `${segment.from} → ${segment.to} · ${segment.flightNo}` : covered.length > 1 ? `${covered[0].from} → ${covered[covered.length - 1].to} · all flights` : "Per traveller"}{bag.ptc ? ` · ${({ ADT: "Adult", CHD: "Child", INF: "Infant" } as Record<string, string>)[bag.ptc] || bag.ptc}` : ""}</p><p className="mt-1 flex flex-wrap gap-x-4 gap-y-1"><span><BriefcaseBusiness className="mr-1 inline size-3.5 text-slate-400" />Check-in <b>{bag.checkIn || bag.raw}</b></span>{bag.cabin ? <span>Cabin <b>{bag.cabin}</b></span> : null}</p></div>; })}</div> : <p className="mt-2 text-sm text-slate-500">The airline did not share baggage details for this fare.</p>}
      </div>
      {showRules ? <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
        <p className="flex items-center gap-2 text-sm font-bold"><RefreshCcw className="size-4 text-primary" />Cancellation & changes</p>
        {journey.rules.length ? <div className="mt-3 space-y-3 text-sm">{journey.rules.map((rule, index) => <div key={`${rule.head}-${index}`}><p className="text-xs font-bold uppercase tracking-wide text-slate-600">{rule.head || "Fare rule"}</p><ul className="mt-1 space-y-1">{rule.items.map((item, itemIndex) => <li key={itemIndex} className="flex justify-between gap-3 rounded-lg bg-white px-2.5 py-1.5"><span className="text-slate-600">{item.description || "Charge"}</span><b className="shrink-0">{/^\d+(\.\d+)?$/.test(item.adult) ? `₹${Number(item.adult).toLocaleString("en-IN")}` : item.adult || "—"}</b></li>)}</ul></div>)}</div> : <p className="mt-2 text-sm text-slate-500">Fare rules were not supplied by the airline.</p>}
      </div> : null}
    </div>
    {journey.fareType ? <p className="flex items-center gap-2 text-xs text-slate-500"><ReceiptText className="size-3.5" />Fare type: {journey.fareType}</p> : null}
  </div>;
}
