import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowLeft, BedDouble, Calendar, CreditCard, ExternalLink, Mail, MapPin, Mountain, Package, Phone, Plane, User, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { AirlineLogo } from "@/components/flight/airline-logo";
import { requireRole } from "@/lib/session";
import { getFlightAfterSales, getTravelerBookingDetail } from "@/lib/dashboard";
import { FlightAfterSales } from "@/components/flight/flight-after-sales";
import { formatDate, formatINR } from "@/lib/utils";
import type { TravelerBookingDetail, TravelerBookingKind } from "@/types/portal/dashboard";

const KINDS: Record<TravelerBookingKind, { label: string; icon: typeof Package; dates: [string, string] }> = {
  package: { label: "Holiday package", icon: Package, dates: ["Travel starts", "Travel ends"] },
  flight: { label: "Flight", icon: Plane, dates: ["Departure", "Return / last arrival"] },
  hotel: { label: "Hotel stay", icon: BedDouble, dates: ["Check-in", "Check-out"] },
  activity: { label: "Activity", icon: Mountain, dates: ["Activity date", ""] },
};
const LINK_LABEL: Record<TravelerBookingKind, string> = { package: "View package", flight: "View e-ticket", hotel: "View hotel", activity: "View activity" };
/** Supplier flight times are airport-local; read them without a time-zone shift. */
const clock = (value: string) => new Date(value.slice(0, 19)).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
const flightStatus = (status: string) => (status === "in_progress" ? "pending" : status);

export async function generateMetadata({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  return { title: `Booking ${decodeURIComponent(reference)}` };
}

function Fact({ icon: Icon, label, value }: { icon: typeof Package; label: string; value: React.ReactNode }) {
  return <div className="flex items-start gap-3 rounded-xl bg-muted/50 p-3"><Icon className="mt-0.5 size-4 shrink-0 text-primary" /><div className="min-w-0"><p className="text-xs text-muted-foreground">{label}</p><div className="truncate text-sm font-semibold">{value}</div></div></div>;
}

export default async function TravelerBookingDetailPage({ params }: { params: Promise<{ kind: string; reference: string }> }) {
  await requireRole(["traveler"]);
  const { kind: rawKind, reference: rawReference } = await params;
  if (!(rawKind in KINDS)) notFound();
  const kind = rawKind as TravelerBookingKind;
  const reference = decodeURIComponent(rawReference);
  const booking: TravelerBookingDetail | null = await getTravelerBookingDetail(kind, reference).catch(() => null);
  if (!booking) notFound();
  // Cancel / change date are read live from the airline; the page still renders if that call fails.
  const afterSales = kind === "flight" ? await getFlightAfterSales(Number(booking.reference)).catch(() => null) : null;
  const meta = KINDS[kind];
  const Icon = meta.icon;
  const status = kind === "flight" ? flightStatus(booking.status) : booking.status;
  const showTime = kind === "flight";
  const when = (value: string | null) => (value ? `${formatDate(value)}${showTime ? ` · ${clock(value)}` : ""}` : "");

  return (
    <div className="space-y-5">
      <Link href="/traveler/bookings" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />My Bookings</Link>

      <Card className="overflow-hidden">
        <CardContent className="flex items-center gap-4 p-4 sm:p-5">
          {kind === "flight"
            ? <AirlineLogo code={booking.journeys[0]?.segments[0]?.airlineCode} name={booking.subtitle} className="size-20 sm:h-28 sm:w-40" />
            : booking.image
            ? <Image src={booking.image} alt="" width={200} height={150} className="size-20 shrink-0 rounded-xl object-cover sm:h-28 sm:w-40" />
            : <div className="flex size-20 shrink-0 items-center justify-center rounded-xl bg-primary/5 text-primary sm:h-28 sm:w-40"><Icon className="size-8" /></div>}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">{meta.label}</p>
            <h1 className="mt-0.5 text-lg font-bold leading-snug sm:text-2xl">{booking.title}</h1>
            {booking.subtitle ? <p className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground">{kind === "flight" ? <Plane className="size-3.5" /> : <MapPin className="size-3.5" />}{booking.subtitle}</p> : null}
            <div className="mt-2 flex flex-wrap items-center gap-2"><StatusBadge status={status} /><span className="font-mono text-xs text-muted-foreground">{kind === "flight" ? `Ref ${booking.reference}` : booking.reference}</span></div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Fact icon={Calendar} label={meta.dates[0]} value={when(booking.startDate) || "—"} />
        {meta.dates[1] && booking.endDate ? <Fact icon={Calendar} label={meta.dates[1]} value={when(booking.endDate)} /> : <Fact icon={Calendar} label="Booked on" value={formatDate(booking.bookedOn)} />}
        <Fact icon={Users} label="Travellers" value={booking.partySummary || "—"} />
        <Fact icon={CreditCard} label="Amount" value={<span className="flex items-center gap-2">{formatINR(booking.amount)}{booking.paymentStatus ? <StatusBadge status={booking.paymentStatus} /> : null}</span>} />
      </div>

      {booking.journeys.length ? (
        <section className="space-y-3">
          <h2 className="text-lg font-bold">Flight details</h2>
          {booking.journeys.map((journey, index) => (
            <Card key={`${journey.label}-${index}`}><CardContent className="space-y-3 p-4">
              <div className="flex items-center justify-between gap-2"><p className="font-semibold">{journey.label}: {journey.fromCity || journey.from} → {journey.toCity || journey.to}</p><span className="text-xs text-muted-foreground">{journey.stops ? `${journey.stops} stop(s)` : "Non-stop"}</span></div>
              {journey.segments.map((segment, segmentIndex) => (
                <div key={`${segment.flightNo}-${segmentIndex}`} className="flex items-center gap-3 rounded-xl border p-3">
                  <div className="text-center"><p className="text-lg font-bold">{segment.from}</p><p className="text-xs text-muted-foreground">{clock(segment.departure)}</p><p className="text-[11px] text-muted-foreground">{formatDate(segment.departure)}</p></div>
                  <div className="flex min-w-0 flex-1 flex-col items-center text-center text-xs text-muted-foreground"><p className="flex max-w-full items-center gap-1.5 truncate font-medium text-foreground"><AirlineLogo code={segment.airlineCode} name={segment.airline} className="size-6 rounded-md" />{segment.airline} {segment.flightNo}</p><div className="my-1 h-px w-full bg-border" /><p>{[segment.duration, segment.cabin].filter(Boolean).join(" · ")}</p>{segment.pnr ? <p className="font-mono text-foreground">PNR {segment.pnr}</p> : null}</div>
                  <div className="text-center"><p className="text-lg font-bold">{segment.to}</p><p className="text-xs text-muted-foreground">{clock(segment.arrival)}</p><p className="text-[11px] text-muted-foreground">{formatDate(segment.arrival)}</p></div>
                </div>
              ))}
            </CardContent></Card>
          ))}
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Traveller details</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {booking.travellers.map((traveller, index) => (
            <Card key={`${traveller.name}-${index}`}><CardContent className="flex gap-3 p-4">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><User className="size-5" /></div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{traveller.name || `Traveller ${index + 1}`}</p>
                <p className="text-xs text-muted-foreground">{traveller.type}</p>
                {traveller.details.length ? <dl className="mt-2 space-y-1 text-sm">{traveller.details.map((item) => <div key={item.label} className="flex gap-2"><dt className="w-28 shrink-0 text-muted-foreground">{item.label}</dt><dd className="min-w-0 break-words font-medium">{item.value}</dd></div>)}</dl> : null}
              </div>
            </CardContent></Card>
          ))}
        </div>
      </section>

      {booking.sections.filter((section) => section.items.length).map((section) => (
        <section key={section.title} className="space-y-3">
          <h2 className="text-lg font-bold">{section.title}</h2>
          <Card><CardContent className="divide-y p-0">{section.items.map((item) => <div key={item.label} className="flex justify-between gap-4 px-4 py-3 text-sm"><span className="text-muted-foreground">{item.label}</span><span className="text-right font-medium">{item.value}</span></div>)}</CardContent></Card>
        </section>
      ))}

      {booking.contact.name || booking.contact.phone || booking.contact.email ? (
        <section className="space-y-3">
          <h2 className="text-lg font-bold">Contact details</h2>
          <Card><CardContent className="grid gap-3 p-4 text-sm sm:grid-cols-3">
            {booking.contact.name ? <p className="flex items-center gap-2"><User className="size-4 text-muted-foreground" />{booking.contact.name}</p> : null}
            {booking.contact.phone ? <p className="flex items-center gap-2"><Phone className="size-4 text-muted-foreground" />{booking.contact.phone}</p> : null}
            {booking.contact.email ? <p className="flex min-w-0 items-center gap-2"><Mail className="size-4 shrink-0 text-muted-foreground" /><span className="truncate">{booking.contact.email}</span></p> : null}
          </CardContent></Card>
        </section>
      ) : null}

      {kind === "flight" ? <FlightAfterSales transactionId={Number(booking.reference)} options={afterSales} /> : null}

      {booking.link ? <Button asChild className="w-full sm:w-auto"><Link href={booking.link}>{LINK_LABEL[kind]}<ExternalLink className="size-4" /></Link></Button> : null}
    </div>
  );
}
