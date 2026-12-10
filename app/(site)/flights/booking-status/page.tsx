"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, CircleAlert, Download, Loader2, Plane, Printer, ReceiptText, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AirlineLogo } from "@/components/flight/airline-logo";
import { portalFlightFetch } from "@/lib/portal-api-client";
import { clock, dayLabel, money } from "@/lib/flight-checkout";

type Segment = { airline: string; airlineCode: string; flightNo: string; from: string; fromCity: string; fromAirport: string; departureTerminal: string; departure: string; to: string; toCity: string; toAirport: string; arrivalTerminal: string; arrival: string; duration: string; cabin: string; pnr: string; refundable: string };
type Journey = { label: string; from: string; to: string; fromCity: string; toCity: string; departure: string; arrival: string; stops: number; segments: Segment[] };
type Ticket = { references: Array<{ transactionId: number; status: string }>; bookedOn: string; status: "confirmed" | "in_progress" | "failed"; currency: string; contact: { name: string; email: string; mobile: string }; journeys: Journey[]; passengers: Array<{ name: string; type: string; dob: string; baggage: string; tickets: string[]; extras: string[] }>; fare: { airline: number; addons: number; total: number; addonLines: Array<{ label: string; amount: number }> } };
type Result = { transactionId: number; amount: number; currency: string; status: string; paymentStatus: string; ticket?: Ticket };

const terminal = (value: string) => value ? `Terminal ${value.replace(/^terminal\s*/i, "")}` : "";

export default function FlightBookingStatusPage() {
  const query = useSearchParams();
  const transactionId = Number(query.get("transactionId") || 0);
  const tui = query.get("tui") || "";
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState(transactionId && tui ? "" : "Flight booking reference is incomplete.");
  const [downloading, setDownloading] = useState(false);

  const confirmed = result?.status === "supplier_confirmed" && result?.paymentStatus === "paid";
  const supplierFailed = result?.status === "supplier_failed" || result?.paymentStatus === "supplier_failed";
  const inProgress = Boolean(result && !confirmed && !supplierFailed && !["failed", "cancelled"].includes(result.paymentStatus));

  useEffect(() => {
    if (!transactionId || !tui) return;
    let active = true;
    let timer = 0;
    const load = async () => {
      try {
        const response = await portalFlightFetch("/api/storefront/flights/booking-status", { method: "POST", body: JSON.stringify({ transactionId, tui }) });
        const payload = await response.json();
        if (!response.ok || !payload.success) throw new Error(payload.message || "Unable to retrieve booking status");
        if (!active) return;
        setResult(payload.data); setError("");
        // Keep polling only while the airline has not reached a final status.
        const done = payload.data.status === "supplier_confirmed" || /failed/.test(String(payload.data.status));
        if (!done) timer = window.setTimeout(() => void load(), 5000);
      } catch (reason) {
        if (active) { setError(reason instanceof Error ? reason.message : "Unable to retrieve booking status"); timer = window.setTimeout(() => void load(), 8000); }
      }
    };
    void load();
    return () => { active = false; window.clearTimeout(timer); };
  }, [transactionId, tui]);

  async function downloadTicket() {
    setDownloading(true);
    try {
      const response = await portalFlightFetch(`/api/storefront/flights/e-ticket?transactionId=${transactionId}&tui=${encodeURIComponent(tui)}`);
      if (!response.ok) throw new Error("Unable to download the e-ticket");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url; link.download = `e-ticket-${transactionId}.pdf`;
      document.body.appendChild(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to download the e-ticket");
    } finally { setDownloading(false); }
  }

  const ticket = result?.ticket;
  const currency = ticket?.currency || result?.currency || "INR";

  return <main className="min-h-screen bg-[#f4f7fb] px-4 py-8 text-slate-900 sm:px-5 print:bg-white print:p-0">
    <div className="mx-auto max-w-4xl space-y-5" data-print-ticket>
      <section className="rounded-3xl border bg-white p-6 shadow-sm sm:p-7 print:border-0 print:p-0 print:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex gap-4">
            <div className={`grid size-12 shrink-0 place-items-center rounded-2xl ${confirmed ? "bg-emerald-100 text-emerald-700" : error || supplierFailed ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}>{result ? confirmed ? <CheckCircle2 className="size-7" /> : inProgress ? <Loader2 className="size-7 animate-spin" /> : <CircleAlert className="size-7" /> : error ? <CircleAlert className="size-7" /> : <Loader2 className="size-7 animate-spin" />}</div>
            <div>
              <h1 className="text-2xl font-extrabold">{!result ? error ? "We couldn't load your booking" : "Confirming your flight booking" : confirmed ? "Your flight is booked" : inProgress ? "Your booking is in progress" : "Flight booking failed"}</h1>
              <p className="mt-1 text-sm text-slate-500">{!result ? error || "Your payment is verified. We are waiting for the airline confirmation." : confirmed ? "The airline confirmed your itinerary. Your e-ticket details are below." : inProgress ? "Payment received. We are confirming your seats with the airline and will update this page automatically." : "The airline did not confirm this booking. Our team will contact you within 30 minutes. Please do not pay again."}</p>
              {result ? <p className="mt-2 text-sm"><span className="text-slate-500">Booking reference</span> <b>{(ticket?.references.map((item) => item.transactionId) || [result.transactionId]).join(", ")}</b>{ticket?.bookedOn ? <span className="text-slate-500"> · Booked {dayLabel(ticket.bookedOn)} {clock(ticket.bookedOn)}</span> : null}</p> : null}
            </div>
          </div>
          {confirmed ? <div className="flex gap-2 print:hidden"><Button variant="outline" onClick={() => void downloadTicket()} disabled={downloading}>{downloading ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}Download e-ticket</Button><Button variant="outline" onClick={() => window.print()}><Printer className="size-4" />Print</Button></div> : null}
        </div>
        {error && result ? <p className="mt-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive print:hidden">{error}</p> : null}
      </section>

      {ticket?.journeys.length ? <section className="rounded-3xl border bg-white p-6 shadow-sm sm:p-7 print:break-inside-avoid print:border print:shadow-none">
        <h2 className="flex items-center gap-2 text-lg font-extrabold"><Plane className="size-5 text-primary" />Flight details</h2>
        <div className="mt-4 space-y-5">{ticket.journeys.map((journey, index) => <div key={`${journey.label}-${index}`} className="rounded-2xl border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl bg-slate-50 px-4 py-3"><p className="flex items-center gap-2 font-bold"><span className="rounded-full bg-primary px-2.5 py-0.5 text-xs text-white">{journey.label}</span>{journey.fromCity || journey.from} <ArrowRight className="size-4" /> {journey.toCity || journey.to}</p><p className="text-sm text-slate-500">{dayLabel(journey.departure)} · {journey.stops ? `${journey.stops} stop` : "Non stop"}</p></div>
          <div className="divide-y">{journey.segments.map((segment, segmentIndex) => <div key={`${segment.flightNo}-${segmentIndex}`} className="grid gap-4 p-4 sm:grid-cols-[170px_minmax(0,1fr)_120px]">
            <div className="flex gap-3"><AirlineLogo code={segment.airlineCode} name={segment.airline} className="size-11 rounded-lg print:border-slate-200" /><div><p className="font-bold leading-tight">{segment.airline}</p><p className="text-xs text-slate-500">{segment.flightNo} · {segment.cabin}</p>{segment.refundable ? <p className="text-xs text-slate-500">{segment.refundable}</p> : null}</div></div>
            <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-3 text-sm">
              <div><b className="text-base">{clock(segment.departure)}</b><p className="text-xs font-semibold">{dayLabel(segment.departure)}</p><p className="mt-1 font-bold">{segment.from} · {segment.fromCity}</p><p className="text-xs text-slate-500">{segment.fromAirport}{segment.departureTerminal ? `, ${terminal(segment.departureTerminal)}` : ""}</p></div>
              <p className="pt-1 text-center text-xs text-slate-500">{segment.duration}<span className="my-1 block h-px w-14 bg-primary/30" /></p>
              <div className="text-right"><b className="text-base">{clock(segment.arrival)}</b><p className="text-xs font-semibold">{dayLabel(segment.arrival)}</p><p className="mt-1 font-bold">{segment.to} · {segment.toCity}</p><p className="text-xs text-slate-500">{segment.toAirport}{segment.arrivalTerminal ? `, ${terminal(segment.arrivalTerminal)}` : ""}</p></div>
            </div>
            <div className="rounded-xl bg-primary/5 p-3 text-center sm:self-center"><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Airline PNR</p><p className="text-lg font-extrabold tracking-wider text-primary">{segment.pnr || "Pending"}</p></div>
          </div>)}</div>
        </div>)}</div>
      </section> : null}

      {ticket?.passengers.length ? <section className="rounded-3xl border bg-white p-6 shadow-sm sm:p-7 print:break-inside-avoid print:border print:shadow-none">
        <h2 className="flex items-center gap-2 text-lg font-extrabold"><UserRound className="size-5 text-primary" />Traveller details</h2>
        <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2 pr-3">Traveller</th><th className="py-2 pr-3">Type</th><th className="py-2 pr-3">Baggage</th><th className="py-2">Ticket / add-ons</th></tr></thead>
          <tbody className="divide-y">{ticket.passengers.map((person, index) => <tr key={`${person.name}-${index}`} className="align-top"><td className="py-3 pr-3 font-semibold">{person.name}</td><td className="py-3 pr-3">{person.type}</td><td className="py-3 pr-3">{person.baggage ? person.baggage.split(",").map((part, partIndex) => <span key={partIndex} className="block">{partIndex ? "Cabin" : "Check-in"} {part.trim()}</span>) : "—"}</td><td className="py-3 text-xs text-slate-600">{person.tickets.map((item) => <span key={item} className="block">{item}</span>)}{person.extras.map((item) => <span key={item} className="block">+ {item}</span>)}{!person.tickets.length && !person.extras.length ? "—" : null}</td></tr>)}</tbody>
        </table></div>
        {ticket.contact.email || ticket.contact.mobile ? <p className="mt-4 text-sm text-slate-500">Booking contact: <b className="text-slate-700">{[ticket.contact.name, ticket.contact.mobile, ticket.contact.email].filter(Boolean).join(" · ")}</b></p> : null}
      </section> : null}

      {ticket || result ? <section className="rounded-3xl border bg-white p-6 shadow-sm sm:p-7 print:break-inside-avoid print:border print:shadow-none">
        <h2 className="flex items-center gap-2 text-lg font-extrabold"><ReceiptText className="size-5 text-primary" />Price details</h2>
        <div className="mt-4 space-y-2 text-sm">
          {ticket ? <div className="flex justify-between"><span>Airline fare (incl. taxes)</span><b>{money(ticket.fare.airline, currency)}</b></div> : null}
          {ticket?.fare.addonLines.map((line) => <div key={line.label} className="flex justify-between pl-3 text-slate-600"><span>{line.label}</span><span>{money(line.amount, currency)}</span></div>)}
          {ticket?.fare.addons ? <div className="flex justify-between"><span>Add-ons</span><b>{money(ticket.fare.addons, currency)}</b></div> : null}
          <div className="flex justify-between border-t pt-3 text-lg font-extrabold"><span>{confirmed ? "Total paid" : "Total"}</span><span className="text-primary">{money(ticket?.fare.total || result?.amount || 0, currency)}</span></div>
          <p className="text-xs text-slate-500">Payment status: {result?.paymentStatus.replaceAll("_", " ")}</p>
        </div>
      </section> : null}

      <div className="flex flex-wrap justify-between gap-3 print:hidden"><Button asChild variant="outline"><Link href="/flights">Book another flight</Link></Button>{confirmed ? <p className="text-xs text-slate-500">Carry a valid photo ID. Check-in opens 2 hours before domestic and 3 hours before international departures.</p> : null}</div>
    </div>
  </main>;
}
