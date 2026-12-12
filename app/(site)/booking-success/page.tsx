import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, CheckCircle2, Download, Mail, MapPin, Phone, Plane, ReceiptText, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getAuthorizedBookingConfirmation } from "@/lib/booking-confirmation";
import { formatDate, formatINR } from "@/lib/utils";
import { CurrencyPrice } from "@/components/currency/currency-price";
import { appConfig } from "@/app/app,config";
import { RefreshWhilePending } from "@/components/booking/refresh-while-pending";

export const metadata: Metadata = {
  title: "Booking Confirmed",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<{ booking?: string; token?: string }>;
const supportNumber = appConfig.mobile.replace(/\D/g, "");
const supportDisplay = supportNumber.startsWith("91") ? `+91 ${supportNumber.slice(2, 7)} ${supportNumber.slice(7)}` : `+${supportNumber}`;

const flightState: Record<string, { label: string; tone: string; note: string }> = {
  confirmed: { label: "Tickets issued", tone: "bg-emerald-100 text-emerald-800", note: "Your e-tickets are ready under My Bookings → Flights." },
  processing: { label: "Issuing tickets", tone: "bg-amber-100 text-amber-800", note: "Payment received. The airline is issuing your tickets; this page updates when they are ready." },
  failed: { label: "Needs attention", tone: "bg-red-100 text-red-800", note: "The airline could not issue the tickets. Our team will contact you to rebook or refund the flights." },
  cancelled: { label: "Cancelled", tone: "bg-slate-200 text-slate-700", note: "These flights were cancelled." },
  held: { label: "Held", tone: "bg-slate-100 text-slate-700", note: "Tickets are issued after payment." },
};
const flightTime = (value: string) => { const match = /T(\d{2}):(\d{2})/.exec(value || ""); if (!match) return ""; const hour = Number(match[1]); return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? "am" : "pm"}`; };

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt><dd className="mt-1 font-semibold">{value}</dd></div>;
}

export default async function BookingSuccessPage({ searchParams }: { searchParams: SearchParams }) {
  const { booking: reference = "", token } = await searchParams;
  const booking = await getAuthorizedBookingConfirmation(reference, token);
  if (!booking) notFound();
  const paid = booking.paymentStatus === "paid";
  const flightAmount = Number(booking.flightAmount || 0);
  const upgrades = (booking.hotelSelections ?? []).filter((item) => !item.isDefault && item.amount);
  const addons = booking.addons ?? [];
  const fees = Number(booking.complianceFee || 0);
  const packageOnly = booking.packageAmount ?? booking.sellingPrice * booking.seats;
  const flights = booking.flights;
  const flightInfo = flights ? flightState[flights.status] ?? flightState.held : null;

  const downloadParams = new URLSearchParams();
  if (token) downloadParams.set("token", token);
  const downloadUrl = `/api/bookings/${encodeURIComponent(booking.bookingNumber)}/confirmation${downloadParams.size ? `?${downloadParams}` : ""}`;
  const tripImage = booking.trip?.images?.[0];

  return (
    <main className={`${paid ? "bg-gradient-to-b from-emerald-50/80" : "bg-gradient-to-b from-secondary/55"} via-background to-background px-4 py-10 sm:px-6 sm:py-14`}>
      <div className="mx-auto max-w-5xl">
        <section className="overflow-hidden rounded-[30px] border border-emerald-200/70 bg-card shadow-xl shadow-emerald-950/5">
          <div className={`${paid ? "from-emerald-600 to-teal-500" : "from-primary to-accent"} bg-gradient-to-r px-6 py-9 text-center text-white sm:px-10`}>
            <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-white/20 ring-1 ring-white/35">
              <CheckCircle2 className="size-9" />
            </span>
            <p className="mt-4 text-sm font-bold uppercase tracking-[0.18em] text-white/85">{paid ? "Payment successful" : "Offline booking received"}</p>
            <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">{paid ? "Your trip is confirmed!" : "Your booking request is saved!"}</h1>
            <p className="mx-auto mt-3 max-w-xl text-white/85">{paid ? `Thank you, ${booking.travelerDetails.name}. Keep this confirmation for your journey.` : `Thank you, ${booking.travelerDetails.name}. The Voibee team will contact you to confirm payment and availability.`}</p>
            <div className="mt-5 inline-flex rounded-full bg-white/15 px-4 py-2 font-mono text-sm font-bold ring-1 ring-white/25">
              Booking ID: {booking.bookingNumber}
            </div>
          </div>

          <div className="grid gap-7 p-5 sm:p-8 lg:grid-cols-[1.35fr_0.65fr]">
            <div className="space-y-6">
              <article className="overflow-hidden rounded-2xl border border-border">
                {tripImage ? <div className="relative h-48"><Image src={tripImage} alt={booking.trip.title} fill sizes="(max-width: 1024px) 100vw, 620px" className="object-cover" /></div> : null}
                <div className="p-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-primary">Trip details</p>
                  <h2 className="mt-1 text-2xl font-bold">{booking.trip.title}</h2>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <Detail label="Destination" value={<span className="flex items-center gap-2"><MapPin className="size-4 text-primary" />{booking.trip.destination}, {booking.trip.country}</span>} />
                    <Detail label="Travelers" value={<span className="flex items-center gap-2"><Users className="size-4 text-primary" />{booking.seats}</span>} />
                    <Detail label="Travel dates" value={<span className="flex items-center gap-2"><CalendarDays className="size-4 text-primary" />{formatDate(booking.travelStartDate)} - {formatDate(booking.travelEndDate)}</span>} />
                    <Detail label="Pickup location" value={booking.trip.pickupLocation || "To be confirmed"} />
                  </div>
                </div>
              </article>

              <article className="rounded-2xl border border-border p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">Traveler details</p>
                <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Detail label="Name" value={booking.travelerDetails.name} />
                  <Detail label="Mobile" value={booking.travelerDetails.phone || booking.travelerDetails.mobile} />
                  <Detail label="Email" value={booking.travelerDetails.email} />
                  <Detail label="Number of travelers" value={booking.travelerDetails.travellers || booking.seats} />
                  {booking.rooms ? <Detail label="Rooms" value={booking.rooms} /> : null}
                </dl>
              </article>

              <RefreshWhilePending pending={flights?.status === "processing"} />
              {flights && flightInfo ? <article className="rounded-2xl border border-border p-5">
                <div className="flex flex-wrap items-center justify-between gap-2"><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary"><Plane className="size-4" />Flights</p><span className={`rounded-full px-3 py-1 text-xs font-bold ${flightInfo.tone}`}>{flightInfo.label}</span></div>
                <ul className="mt-4 space-y-3">{flights.journeys.map((journey) => <li key={`${journey.label}-${journey.departure}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-secondary/40 p-3 text-sm"><div><p className="font-bold">{journey.label}: {journey.fromCity || journey.from} → {journey.toCity || journey.to}</p><p className="text-muted-foreground">{journey.airline} {journey.flightNos} · {formatDate(journey.departure)}, {flightTime(journey.departure)}</p></div><div className="text-right"><p className="text-xs font-semibold uppercase text-muted-foreground">Airline PNR</p><p className="font-mono font-bold">{journey.pnr || "Pending"}</p></div></li>)}</ul>
                <p className="mt-3 text-xs text-muted-foreground">{flightInfo.note} Reference {flights.transactionIds.join(", ")}.</p>
              </article> : null}
            </div>

            <aside className="space-y-5">
              <article className="rounded-2xl border border-border bg-secondary/30 p-5">
                <div className="flex items-center gap-2"><ReceiptText className="size-5 text-primary" /><h2 className="font-bold">Payment summary</h2></div>
                <dl className="mt-5 space-y-3 text-sm">
                  {booking.priceLines?.length ? booking.priceLines.map((line) => <div key={line.type} className="flex justify-between gap-3"><dt className="text-muted-foreground">{line.label} × {line.count}{line.free ? ` (${line.free} free)` : ""}</dt><dd className="font-semibold">{line.amount ? <CurrencyPrice amount={line.amount} /> : "Free"}</dd></div>) : <>
                  <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Price per traveler</dt><dd className="font-semibold"><CurrencyPrice amount={booking.sellingPrice} /></dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Travelers</dt><dd className="font-semibold">{booking.seats}</dd></div></>}
                  <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{booking.stayNights?.length || booking.activityCharges?.length ? "Package (without hotels & activities)" : "Package"}</dt><dd className="font-semibold"><CurrencyPrice amount={packageOnly} /></dd></div>
                  {booking.stayNights?.length ? <>{booking.stayNights.map((night) => <div key={`night-${night.day}`} className="flex justify-between gap-3"><dt className="text-muted-foreground">Night {night.day}: {night.name}, {night.roomName} × {night.rooms}</dt><dd className="font-semibold"><CurrencyPrice amount={night.amount} /></dd></div>)}</> : null}
                  {booking.activityCharges?.length ? <>{booking.activityCharges.map((activity) => <div key={`activity-${activity.id}-${activity.day}`} className="flex justify-between gap-3"><dt className="text-muted-foreground">Day {activity.day}: {activity.name}{activity.included ? " (included)" : ""}</dt><dd className="font-semibold">{activity.amount ? <CurrencyPrice amount={activity.amount} /> : "Free"}</dd></div>)}</> : null}
                  {upgrades.map((item) => <div key={`hotel-${item.day}`} className="flex justify-between gap-3"><dt className="text-muted-foreground">Day {item.day}: {item.name}</dt><dd className="font-semibold">{item.amount < 0 ? "−" : ""}<CurrencyPrice amount={Math.abs(item.amount)} /></dd></div>)}
                  {addons.map((item) => <div key={`addon-${item.name}`} className="flex justify-between gap-3"><dt className="text-muted-foreground">{item.name}</dt><dd className="font-semibold"><CurrencyPrice amount={item.amount} /></dd></div>)}
                  {booking.activityAmount && !booking.activityCharges?.length ? <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Activities</dt><dd className="font-semibold"><CurrencyPrice amount={booking.activityAmount} /></dd></div> : null}
                  {fees ? <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Visa / permit fees</dt><dd className="font-semibold"><CurrencyPrice amount={fees} /></dd></div> : null}
                  {flightAmount ? <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Flights</dt><dd className="font-semibold"><CurrencyPrice amount={flightAmount} /></dd></div> : null}
                  <div className="flex justify-between gap-3 border-t border-border pt-3 text-base"><dt className="font-bold">{paid ? "Amount paid" : "Amount payable"}</dt><dd className="text-right font-extrabold text-primary">{formatINR(booking.totalAmount + flightAmount)}<span className="block text-xs font-medium text-muted-foreground">{paid ? "charged in Indian rupees" : "payable in Indian rupees"}</span></dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Payment status</dt><dd className={`font-bold ${paid ? "text-emerald-600" : "text-amber-600"}`}>{paid ? "Paid" : "Not paid"}</dd></div>
                </dl>
              </article>

              <article className="rounded-2xl border border-primary/20 bg-primary/5 p-5">
                <h2 className="font-bold">Need help?</h2>
                <p className="mt-1 text-sm text-muted-foreground">The Voibee team is ready to assist with your booking.</p>
                <div className="mt-4 space-y-2 text-sm font-semibold">
                  <a href={`tel:+${supportNumber}`} className="flex items-center gap-2 hover:text-primary"><Phone className="size-4 text-primary" />{supportDisplay}</a>
                  <a href={`mailto:${appConfig.email}`} className="flex items-center gap-2 hover:text-primary"><Mail className="size-4 text-primary" />{appConfig.email}</a>
                </div>
              </article>

              <Button asChild variant="default" size="lg" className="w-full">
                <a href={downloadUrl} download><Download className="size-4" />Download booking PDF</a>
              </Button>
              <Button asChild variant="outline" size="lg" className="w-full"><Link href={`/packages/${booking.trip.slug}`}>View trip details</Link></Button>
            </aside>
          </div>
        </section>
        <p className="mt-5 text-center text-sm text-muted-foreground">A copy of this confirmation can be downloaded anytime from this page.</p>
      </div>
    </main>
  );
}
