"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { CalendarDays, CheckCircle2, CreditCard, Loader2, MapPin, Phone, Plane, Plus, Send, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatINR } from "@/lib/utils";
import { useCurrency } from "@/components/currency/currency-provider";
import type { BookingDraft } from "@/components/booking/booking-box";
import { appConfig } from "@/app/app,config";
import { AirlineLogo } from "@/components/flight/airline-logo";
import { BOOKING_DRAFT_KEY, packageFlightsUrl, writeBookingDraft } from "@/lib/package-flight";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

type TripSummary = {
  _id: string;
  slug: string;
  title: string;
  destination: string;
  country: string;
  image: string;
  basePrice: number;
};

function loadRazorpay(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function BookingReview({ hasActivities, trip }: { hasActivities: boolean; trip: TripSummary }) {
  const router = useRouter();
  const { formatCurrency, currency } = useCurrency();
  const [loading, setLoading] = useState<"online" | "offline" | null>(null);
  // Visa/permit request saved (no payment): show the "team will contact you" message.
  const [enquiryDone, setEnquiryDone] = useState<string | null>(null);
  const [, setVersion] = useState(0);
  const storedDraft = useSyncExternalStore(
    () => () => undefined,
    () => sessionStorage.getItem(BOOKING_DRAFT_KEY),
    () => null,
  );
  const draft = useMemo(() => {
    try {
      const value = storedDraft ? (JSON.parse(storedDraft) as BookingDraft) : null;
      return value?.slug === trip.slug && value.tripId === trip._id ? value : null;
    } catch {
      return null;
    }
  }, [storedDraft, trip._id, trip.slug]);

  // An unpaid online booking for this exact draft: retrying payment reuses it
  // (same booking, same Razorpay order) instead of holding more seats.
  const pendingOnline = useRef<{ draft: string; data: Record<string, string | number | boolean> } | null>(null);

  async function openCheckout(data: Record<string, string | number | boolean>) {
    if (!draft) return;
    const ready = await loadRazorpay();
    if (!ready) throw new Error("Could not load Razorpay");
    const razorpay = new window.Razorpay!({
      key: data.keyId,
      amount: Number(data.amount) * 100,
      currency: "INR",
      name: appConfig.appName,
      description: draft.flight ? `${trip.title} + flights` : trip.title,
      order_id: data.razorpayOrderId,
      prefill: { name: draft.name, email: draft.email, contact: draft.mobile },
      theme: { color: "#0D4884" },
      handler: (payment: Record<string, string>) => void confirm({ bookingId: data.bookingId, confirmationToken: data.confirmationToken, ...payment }),
      modal: { ondismiss: () => { setLoading(null); toast.message("Payment cancelled. Your unpaid booking is saved; seats are held for 30 minutes."); } },
    });
    // Razorpay keeps the checkout open so the traveller can try another method.
    (razorpay as unknown as { on?: (event: string, handler: (response: { error?: { description?: string } }) => void) => void }).on?.("payment.failed", (response) => {
      toast.error(`Payment failed${response?.error?.description ? `: ${response.error.description}` : ""}. You can try again or choose another method.`);
    });
    razorpay.open();
  }

  async function createBooking(mode: "online" | "offline") {
    if (!draft) return;
    setLoading(mode);

    try {
      const draftKey = JSON.stringify(draft);
      if (mode === "online" && pendingOnline.current?.draft === draftKey) {
        await openCheckout(pendingOnline.current.data);
        return;
      }
      const activityAmount = (draft.selectedActivities ?? []).reduce((total, activity) => total + activity.basePrice * activity.adultTickets + (activity.childPrice ?? activity.basePrice) * activity.childTickets, 0);
      const activityRequest = draft.selectedActivities?.length
        ? `Activities: ${draft.selectedActivities.map((activity) => `${activity.title} (${activity.activityDate}; ${activity.adultTickets} adult, ${activity.childTickets} child)`).join("; ")}.`
        : undefined;
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tripId: draft.tripId,
          partnerSlug: draft.partnerSlug,
          bookingMode: mode,
          seats: draft.seats,
          activityAmount,
          travelStartDate: draft.travelStartDate,
          travelEndDate: draft.travelEndDate,
          travelerDetails: {
            name: draft.name,
            email: draft.email,
            // The Portal owns the booking schema and stores E.164 contact
            // numbers as `phone`; the website draft keeps this value under
            // `mobile` for its traveler-facing UI.
            phone: draft.mobile,
            travellers: draft.seats,
            departureCity: draft.departureCity,
            fromAirport: draft.fromAirport,
            adults: draft.adults,
            childrenWithBed: draft.childrenWithBed,
            childrenWithoutBed: draft.childrenWithoutBed,
            infants: draft.infants,
            notes: activityRequest,
          },
          travelCompliance: draft.travelCompliance,
          travellerCompliance: draft.travellerCompliance,
          wantsFlight: Boolean(draft.wantsFlight),
          hotelChoices: draft.hotelChoices ?? [],
          addonIds: draft.addonIds ?? [],
          // Held flights are paid in the same Razorpay order as the package.
          ...(draft.flight && !draft.enquiry ? { flight: { transactionId: draft.flight.transactionId, tui: draft.flight.tui } } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Could not create booking");

      const data = result.data as Record<string, string | number | boolean>;
      if (data.enquiry) {
        sessionStorage.removeItem(BOOKING_DRAFT_KEY);
        setEnquiryDone(String(data.bookingNumber));
        setLoading(null);
        return;
      }
      if (mode === "offline") return finish(String(data.bookingNumber), String(data.confirmationToken));
      if (data.mock) return confirm({ bookingId: data.bookingId, confirmationToken: data.confirmationToken, mock: true });

      pendingOnline.current = { draft: draftKey, data };
      await openCheckout(data);
    } catch (error) {
      toast.error((error as Error).message);
      setLoading(null);
    }
  }

  async function confirm(payload: Record<string, unknown>) {
    const response = await fetch("/api/payments/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      setLoading(null);
      return toast.error(result.message || "Payment verification failed");
    }
    const flights = result.data.flights as { flightStatus?: string } | null | undefined;
    if (flights?.flightStatus === "failed") toast.error("Your package is confirmed, but the airline could not ticket the flights. Our team will contact you about the flights.");
    else if (flights?.flightStatus === "processing") toast.message("Your package is confirmed. The airline is still ticketing your flights; you'll find them in My Bookings.");
    finish(result.data.bookingNumber, String(payload.confirmationToken));
  }

  function setFlights(wanted: boolean) {
    if (!draft) return;
    writeBookingDraft({ ...draft, wantsFlight: wanted, flight: wanted ? draft.flight : undefined });
    setVersion((value) => value + 1);
  }

  function finish(bookingNumber: string, token: string) {
    sessionStorage.removeItem("voibee-booking-draft");
    router.push(`/booking-success?booking=${encodeURIComponent(bookingNumber)}&token=${encodeURIComponent(token)}`);
  }

  if (enquiryDone) {
    return <main className="min-h-[65vh] bg-white px-4 py-16"><div className="mx-auto max-w-xl rounded-3xl border border-border p-8 text-center"><CheckCircle2 className="mx-auto size-12 text-emerald-600" /><h1 className="mt-4 text-2xl font-extrabold">Request received</h1><p className="mt-2 text-muted-foreground">Reference <b className="text-foreground">{enquiryDone}</b>. The Voibee team will contact you shortly to arrange the visa / permit and complete your booking. No payment has been taken.</p><Button asChild className="mt-6"><Link href={`/packages/${trip.slug}`}>Back to the package</Link></Button></div></main>;
  }

  if (!draft) {
    return <main className="min-h-[65vh] bg-white px-4 py-16"><div className="mx-auto max-w-xl rounded-3xl border border-border p-8 text-center"><h1 className="text-2xl font-extrabold">Booking details not found</h1><p className="mt-2 text-muted-foreground">Return to the package and enter your traveler details again.</p><Button asChild className="mt-6"><Link href={`/packages/${trip.slug}`}>Back to package</Link></Button></div></main>;
  }

  const activitiesUrl = `/booking-review/activities?package=${encodeURIComponent(trip.slug)}`;
  const selectedActivities = draft.selectedActivities ?? [];
  const activityAmount = selectedActivities.reduce((total, activity) => total + activity.basePrice * activity.adultTickets + (activity.childPrice ?? activity.basePrice) * activity.childTickets, 0);
  const enquiry = Boolean(draft.enquiry);
  const flight = draft.wantsFlight && !enquiry ? draft.flight : undefined;
  const needsFlights = Boolean(draft.wantsFlight && !enquiry && !flight);
  const extras = draft.extras;
  const packageAmount = draft.packageAmount ?? draft.pricePerPerson * draft.seats;
  const bookingTotal = draft.totalAmount + (extras?.amount ?? 0) + activityAmount + (flight?.amount ?? 0);
  const travelDates = draft.travelStartDate
    ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${draft.travelStartDate}T00:00:00`))
    : "Travel date to be confirmed";

  return <main className="min-h-screen bg-slate-50/60 px-4 py-10 sm:px-6"><div className="mx-auto max-w-5xl"><div className="mb-7"><p className="text-sm font-bold uppercase tracking-wider text-primary">Final step</p><h1 className="mt-1 text-3xl font-extrabold text-slate-950">Review your booking</h1></div><div className="grid gap-6 lg:grid-cols-[1fr_340px]"><div className="space-y-6"><article className="overflow-hidden rounded-3xl border border-border bg-white shadow-sm"><div className="flex"><div className="relative h-32 w-32 shrink-0 bg-secondary sm:h-36 sm:w-44">{trip.image ? <Image src={trip.image} alt={trip.title} fill unoptimized sizes="176px" className="object-cover" /> : <div className="grid h-full place-items-center text-xs font-semibold text-muted-foreground">Voibee holiday</div>}</div><div className="min-w-0 p-5"><h2 className=" truncate text-lg font-extrabold text-slate-950 sm:text-xl">{trip.title}</h2><div className="mt-3 space-y-1.5 text-sm text-muted-foreground"><p className="flex items-center gap-2"><MapPin className="size-4 text-primary" />{trip.destination}, {trip.country}</p><p className="flex items-center gap-2"><CalendarDays className="size-4 text-primary" />{travelDates}</p><p>{draft.seats} traveler{draft.seats === 1 ? "" : "s"} · {formatCurrency(draft.pricePerPerson)} per adult</p></div></div></div></article><article className="rounded-3xl border border-border bg-white p-6 shadow-sm"><p className="text-xs font-bold uppercase tracking-wider text-primary">Lead traveler</p><p className="mt-3 font-bold">{draft.name}</p><p className="text-sm text-muted-foreground">{draft.email} · {draft.mobile}</p></article>{draft.wantsFlight && !enquiry ? <article className="rounded-3xl border border-border bg-white p-6 shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-primary">Flights</p><h2 className="mt-1 text-xl font-extrabold">{flight ? "Your flights" : "Choose your flights"}</h2></div><div className="flex gap-2"><Button asChild variant={flight ? "outline" : "default"}><Link href={packageFlightsUrl(draft)}><Plane className="size-4" />{flight ? "Change flights" : "Select flights"}</Link></Button><Button type="button" variant="ghost" onClick={() => setFlights(false)}><X className="size-4" />No flights</Button></div></div>{flight ? <ul className="mt-5 space-y-2">{flight.journeys.map((journey) => <li key={`${journey.label}-${journey.departure}`} className="flex items-center gap-3 rounded-xl bg-secondary/60 p-3 text-sm"><AirlineLogo code={journey.airlineCode} name={journey.airline} className="size-9 rounded-lg" /><span className="min-w-0 flex-1"><b>{journey.label}: {journey.from} → {journey.to}</b><span className="block text-xs text-muted-foreground">{journey.airline} {journey.flightNo} · {journey.departure ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(journey.departure.slice(0, 19))) : ""}</span></span></li>)}<li className="text-xs text-muted-foreground">Held with the airline · Itinerary {flight.transactionId}. Tickets are issued right after payment.</li></ul> : <p className="mt-3 text-sm text-muted-foreground">Pick flights for {draft.seats} traveller{draft.seats === 1 ? "" : "s"} on your package dates. The package and flights are paid together.</p>}</article> : null}{enquiry ? <article className="rounded-3xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900"><p className="font-bold">Visa / permit assistance needed</p><p className="mt-1">Some travellers don&apos;t have the {[draft.travelCompliance?.visa && !draft.travelCompliance.visa.hasDocument ? "visa" : "", draft.travelCompliance?.permit && !draft.travelCompliance.permit.hasDocument ? "permit" : ""].filter(Boolean).join(" / ")} yet. Send this request with their documents; the Voibee team will contact you to arrange it{draft.wantsFlight ? " and your flights" : ""} and complete the booking. No payment now.</p></article> : null}{hasActivities ? <article className="rounded-3xl border border-border bg-white p-6 shadow-sm"><div className="flex items-center justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-wider text-primary">Things to do</p><h2 className="mt-1 text-xl font-extrabold">Add activities</h2></div><Button asChild variant="outline"><Link href={activitiesUrl}><Plus className="size-4" />Add activities</Link></Button></div>{selectedActivities.length ? <ul className="mt-5 space-y-2">{selectedActivities.map((activity) => <li key={activity._id} className="flex justify-between gap-3 rounded-xl bg-secondary/60 p-3 text-sm"><span><b>{activity.title}</b><span className="block text-xs text-muted-foreground">{activity.activityDate}</span></span><span>{activity.adultTickets + activity.childTickets} ticket(s)</span></li>)}</ul> : null}</article> : null}</div><aside className="h-fit rounded-3xl border border-primary/15 bg-white p-6 shadow-lg"><h2 className="text-lg font-extrabold">Price details</h2><div className="mt-5 space-y-3 text-sm">{draft.priceLines?.length ? draft.priceLines.map((line) => <div key={line.type} className="flex justify-between gap-3"><span className="text-muted-foreground">{line.count === line.free ? `${line.label} × ${line.count}` : `${line.label} ${formatCurrency(line.unitPrice)} × ${line.count - line.free}${line.free ? ` (+${line.free} free)` : ""}`}</span><b>{line.amount ? formatCurrency(line.amount) : "Free"}</b></div>) : <div className="flex justify-between"><span className="text-muted-foreground">Package {formatCurrency(draft.pricePerPerson)} × {draft.seats}</span><b>{formatCurrency(packageAmount)}</b></div>}{draft.totalAmount - packageAmount > 0 ? <div className="flex justify-between"><span className="text-muted-foreground">{draft.visaFee && draft.permitFee ? "Visa & permit fees" : draft.visaFee ? "Visa fees" : "Permit fees"}</span><b>{formatCurrency(draft.totalAmount - packageAmount)}</b></div> : null}{selectedActivities.length ? <><p className="pt-2 font-bold">Activities</p>{selectedActivities.map((activity) => <div key={activity._id} className="flex justify-between gap-3"><span>{activity.title} · {formatCurrency(activity.basePrice)} × {activity.adultTickets + activity.childTickets}</span><b>{formatCurrency(activity.basePrice * activity.adultTickets + (activity.childPrice ?? activity.basePrice) * activity.childTickets)}</b></div>)}</> : null}{extras?.hotels.filter((hotel) => !hotel.isDefault && hotel.amount).map((hotel) => <div key={`hotel-${hotel.day}`} className="flex justify-between gap-3"><span className="text-muted-foreground">Day {hotel.day}: {hotel.name}</span><b>{formatCurrency(hotel.amount)}</b></div>)}{extras?.addons.map((addon) => <div key={`addon-${addon.id}`} className="flex justify-between gap-3"><span className="text-muted-foreground">{addon.name}{addon.quantity > 1 ? ` × ${addon.quantity}` : ""}</span><b>{formatCurrency(addon.amount)}</b></div>)}{flight ? <div className="flex justify-between"><span className="text-muted-foreground">Flights ({draft.seats} traveller{draft.seats === 1 ? "" : "s"})</span><b>{formatCurrency(flight.amount)}</b></div> : null}<div className="flex justify-between border-t border-border pt-4 text-lg"><span className="font-bold">{enquiry ? "Estimated total" : "Total"}</span><span className="font-extrabold text-primary">{formatCurrency(bookingTotal)}</span></div></div>{currency !== "INR" ? <p className="mt-3 text-xs text-muted-foreground">Displayed in {currency} at an approximate rate. You are charged <b className="text-foreground">{formatINR(bookingTotal)}</b> in Indian rupees; your bank converts it to your card currency.</p> : null}<div className="mt-6 space-y-3">{enquiry ? <Button size="lg" className="w-full" disabled={loading !== null} onClick={() => void createBooking("offline")}>{loading ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Send booking request</Button> : <><Button size="lg" className="w-full" disabled={loading !== null || needsFlights} onClick={() => void createBooking("online")}>{loading === "online" ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />}{flight ? "Pay for package + flights" : "Pay Online"}</Button>{needsFlights ? <p className="text-center text-xs text-muted-foreground">Select your flights first, or choose “No flights”.</p> : null}{!flight ? <Button variant="outline" size="lg" className="w-full" disabled={loading !== null || needsFlights} onClick={() => void createBooking("offline")}>{loading === "offline" ? <Loader2 className="size-4 animate-spin" /> : <Phone className="size-4" />}Confirm & Pay Offline</Button> : null}</>}</div></aside></div></div></main>;
}
