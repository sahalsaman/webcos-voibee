import { Fragment } from "react";
import Link from "next/link";
import Image from "next/image";
import { BedDouble, Bus, Calendar, CheckCircle2, ChevronRight, Clock, MapPin, Mountain, Package, Plane, ShoppingBag, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { AirlineLogo } from "@/components/flight/airline-logo";
import { requireRole } from "@/lib/session";
import { getTravelerAllBookings } from "@/lib/dashboard";
import { formatINR, formatDate, cn } from "@/lib/utils";
import type { TravelerAllBookings } from "@/types/portal/dashboard";

const FALLBACK = "https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=300&q=60";
const TABS = [
  { key: "all", label: "All", short: "All", icon: ShoppingBag },
  { key: "packages", label: "Holiday packages", short: "Holidays", icon: Package },
  { key: "flights", label: "Flights", short: "Flights", icon: Plane },
  { key: "hotels", label: "Hotels", short: "Hotels", icon: BedDouble },
  { key: "activities", label: "Activities", short: "Activities", icon: Mountain },
  { key: "transport", label: "Transportation", short: "Transport", icon: Bus },
] as const;
type Tab = (typeof TABS)[number]["key"];

interface PackageBooking {
  _id: string; bookingNumber: string; seats: number; totalAmount: number; status: string; paymentStatus: string; createdAt: string; travelStartDate?: string | null; travelEndDate?: string | null;
  trip?: { title: string; destination: string; images: string[]; slug: string; startDate: string; endDate: string } | null;
}
const clock = (value: string) => new Date(value.slice(0, 19)).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
const flightStatus = (status: string) => (status === "in_progress" ? "pending" : status === "failed" ? "failed" : "confirmed");

function Thumb({ src, icon: Icon }: { src?: string; icon: typeof Package }) {
  return src
    ? <Image src={src} alt="" width={160} height={120} className="size-20 shrink-0 rounded-xl object-cover sm:h-24 sm:w-32" />
    : <div className="flex size-20 shrink-0 items-center justify-center rounded-xl bg-primary/5 text-primary sm:h-24 sm:w-32"><Icon className="size-7 sm:size-8" /></div>;
}
/** Horizontal booking card; the whole card opens the booking detail page. */
function Row({ href, thumb, title, status, meta, amount, reference }: { href: string; thumb: React.ReactNode; title: React.ReactNode; status: string; meta: React.ReactNode[]; amount?: number; reference: string }) {
  return (
    <Link href={href} className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      <Card className="transition-shadow group-hover:shadow-md">
        <CardContent className="flex items-center gap-3 p-3 sm:gap-4 sm:p-4">
          {thumb}
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h3 className="line-clamp-2 font-semibold leading-snug sm:line-clamp-1">{title}</h3>
              <StatusBadge status={status} />
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">{meta.filter(Boolean).map((item, index) => <span key={index} className="flex min-w-0 items-center gap-1">{item}</span>)}</div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-muted-foreground">{reference}</span>
              <span className="flex items-center gap-1 text-sm">
                {amount !== undefined ? <span className="font-bold">{formatINR(amount)}</span> : null}
                <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

export default async function MyBookingsPage({ searchParams }: { searchParams: Promise<{ success?: string; tab?: string }> }) {
  await requireRole(["traveler"]);
  const { success, tab: rawTab } = await searchParams;
  const tab: Tab = TABS.some((item) => item.key === rawTab) ? rawTab as Tab : "all";
  const data: TravelerAllBookings = await getTravelerAllBookings().catch(() => ({ packages: [], flights: [], hotels: [], activities: [], transports: [] }));
  const packages = data.packages as PackageBooking[];
  const counts: Record<Tab, number> = {
    all: packages.length + data.flights.length + data.hotels.length + data.activities.length,
    packages: packages.length, flights: data.flights.length, hotels: data.hotels.length, activities: data.activities.length, transport: data.transports.length,
  };
  const show = (key: Tab) => tab === "all" || tab === key;

  const packageRows = packages.map((b) => (
    <Row key={`p-${b._id}`} href={`/traveler/bookings/package/${encodeURIComponent(b.bookingNumber)}`} reference={b.bookingNumber} thumb={<Thumb src={b.trip?.images?.[0] || FALLBACK} icon={Package} />} title={b.trip?.title ?? "Holiday package"} status={b.status}
      meta={[<Fragment key="m1"><MapPin className="size-3.5" />{b.trip?.destination}</Fragment>, <Fragment key="m2"><Calendar className="size-3.5" />{formatDate(b.travelStartDate || b.trip?.startDate || b.createdAt)}</Fragment>, <Fragment key="m3"><Users className="size-3.5" />{b.seats} traveller(s)</Fragment>]}
      amount={b.totalAmount} />
  ));
  const flightRows = data.flights.map((f) => {
    const first = f.journeys[0];
    const last = f.journeys[f.journeys.length - 1];
    const route = f.journeys.length > 1 && first && last && last.to === first.from ? `${first.from} ⇄ ${first.to}` : f.journeys.map((j) => `${j.from} → ${j.to}`).join(", ");
    return (
      <Row key={`f-${f.transactionId}`} href={`/traveler/bookings/flight/${f.transactionId}`} reference={`Ref ${f.transactionId}`} thumb={<AirlineLogo code={first?.airlineCode} name={first?.airline} className="size-20 sm:h-24 sm:w-32" />} title={route || "Flight"} status={flightStatus(f.status)}
        meta={[...f.journeys.map((j, ji) => <Fragment key={`j${ji}`}><Plane className="size-3.5" />{j.label}: {j.airline} {j.flightNo} · {formatDate(j.departure)} {clock(j.departure)}{j.pnr ? ` · PNR ${j.pnr}` : ""}</Fragment>), <Fragment key="m6"><Users className="size-3.5" />{f.travellers} traveller(s)</Fragment>]}
        amount={f.amount} />
    );
  });
  const hotelRows = data.hotels.map((h) => (
    <Row key={`h-${h._id}`} href={`/traveler/bookings/hotel/${encodeURIComponent(h.trackingNumber)}`} reference={h.confirmationNumber || h.trackingNumber} thumb={<Thumb src={h.hotel?.images?.[0]} icon={BedDouble} />} title={h.hotelName} status={h.status}
      meta={[<Fragment key="m8"><MapPin className="size-3.5" />{h.destination}</Fragment>, <Fragment key="m9"><Calendar className="size-3.5" />{formatDate(h.checkIn)} – {formatDate(h.checkOut)}</Fragment>, h.rooms ? <Fragment key="m10">{h.rooms} room(s){h.roomType ? ` · ${h.roomType}` : ""}</Fragment> : null, h.guests ? <Fragment key="m11"><Users className="size-3.5" />{h.guests} guest(s)</Fragment> : null]}
      amount={h.amount || h.price} />
  ));
  const activityRows = data.activities.map((a) => (
    <Row key={`a-${a._id}`} href={`/traveler/bookings/activity/${encodeURIComponent(a.bookingNumber)}`} reference={a.bookingNumber} thumb={<Thumb src={a.activity?.images?.[0]} icon={Mountain} />} title={a.activity?.title ?? "Activity"} status={a.status}
      meta={[a.activity?.destination ? <Fragment key="m13"><MapPin className="size-3.5" />{a.activity.destination}</Fragment> : null, <Fragment key="m14"><Calendar className="size-3.5" />{formatDate(a.activityDate)}</Fragment>, a.timeSlot ? <Fragment key="m15"><Clock className="size-3.5" />{a.timeSlot}</Fragment> : null, <Fragment key="m16"><Users className="size-3.5" />{a.totalParticipants} participant(s)</Fragment>]}
      amount={a.totalAmount} />
  ));
  const transportRows = data.transports.map((t, index) => (
    <Row key={`t-${t.bookingNumber}-${index}`} href={`/traveler/bookings/package/${encodeURIComponent(t.bookingNumber)}`} reference={t.bookingNumber} thumb={<Thumb src={t.vehicle.image} icon={Bus} />} title={[t.vehicle.name, t.vehicle.type].filter(Boolean).join(" · ") || "Transport"} status={t.status}
      meta={[<Fragment key="m18"><Package className="size-3.5" />Included in {t.packageTitle}</Fragment>, t.destination ? <Fragment key="m19"><MapPin className="size-3.5" />{t.destination}</Fragment> : null, t.startDate ? <Fragment key="m20"><Calendar className="size-3.5" />{formatDate(t.startDate)}{t.endDate ? ` – ${formatDate(t.endDate)}` : ""}</Fragment> : null, t.vehicle.units.length ? <Fragment key="m21">{t.vehicle.units.join(", ")}</Fragment> : null, t.vehicle.capacity ? <Fragment key="m22"><Users className="size-3.5" />Up to {t.vehicle.capacity} passengers</Fragment> : null]} />
  ));

  const sections: Array<[Tab, string, React.ReactNode[]]> = [
    ["packages", "Holiday packages", packageRows], ["flights", "Flights", flightRows], ["hotels", "Hotels", hotelRows],
    ["activities", "Activities", activityRows], ["transport", "Transportation", transportRows],
  ];
  const visible = sections.filter(([key]) => show(key) && (tab !== "all" || key !== "transport"));
  const nothing = visible.every(([, , rows]) => !rows.length);
  const empty: Record<Tab, { title: string; text: string; href: string; cta: string }> = {
    all: { title: "No bookings yet", text: "Your packages, flights, hotels and activities will show up here.", href: "/packages", cta: "Explore packages" },
    packages: { title: "No holiday packages yet", text: "Booked holiday packages show up here.", href: "/packages", cta: "Explore packages" },
    flights: { title: "No flights yet", text: "Booked flights and their e-tickets show up here.", href: "/flights", cta: "Search flights" },
    hotels: { title: "No hotel stays yet", text: "Hotel bookings show up here.", href: "/hotels", cta: "Find hotels" },
    activities: { title: "No activities yet", text: "Booked activities show up here.", href: "/activities", cta: "Explore activities" },
    transport: { title: "No transportation yet", text: "Vehicles included in your booked holiday packages show up here.", href: "/packages", cta: "Explore packages" },
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">My Bookings</h1>
        <p className="text-muted-foreground">{counts.all} booking(s)</p>
      </div>

      {success ? (
        <Card className="border-success/40 bg-success/5">
          <CardContent className="flex items-center gap-3 p-4">
            <CheckCircle2 className="size-5 text-success" />
            <p className="text-sm">Booking <span className="font-mono font-semibold">{success}</span> confirmed. A confirmation has been sent to your email.</p>
          </CardContent>
        </Card>
      ) : null}

      {/* Mobile: every type visible at once as an icon grid, no sideways scrolling. */}
      <nav className="grid grid-cols-6 gap-1 rounded-2xl border bg-card p-1 sm:hidden" aria-label="Booking type">
        {TABS.map((item) => {
          const active = tab === item.key;
          const href = item.key === "all" ? "/traveler/bookings" : `/traveler/bookings?tab=${item.key}`;
          return (
            <Link key={item.key} href={href} aria-current={active ? "page" : undefined} aria-label={`${item.label} (${counts[item.key]})`}
              className={cn("relative flex flex-col items-center gap-1 rounded-xl px-0.5 py-2 text-[10.5px] font-medium leading-none transition-colors", active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>
              <item.icon className="size-5" />
              <span className="max-w-full truncate">{item.short}</span>
              {counts[item.key] ? <span className={cn("absolute right-1 top-1 min-w-4 rounded-full px-1 text-center text-[9px] font-bold leading-4", active ? "bg-white text-primary" : "bg-primary text-primary-foreground")}>{counts[item.key]}</span> : null}
            </Link>
          );
        })}
      </nav>

      <nav className="hidden gap-2 overflow-x-auto pb-1 sm:flex" aria-label="Booking type">
        {TABS.map((item) => (
          <Link key={item.key} href={item.key === "all" ? "/traveler/bookings" : `/traveler/bookings?tab=${item.key}`} aria-current={tab === item.key ? "page" : undefined}
            className={cn("flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors", tab === item.key ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted")}>
            <item.icon className="size-4" />{item.label}<span className={cn("rounded-full px-1.5 text-xs", tab === item.key ? "bg-white/20" : "bg-muted")}>{counts[item.key]}</span>
          </Link>
        ))}
      </nav>

      {nothing ? (
        <EmptyState icon={ShoppingBag} title={empty[tab].title} description={empty[tab].text} action={<Button asChild variant="default"><Link href={empty[tab].href}>{empty[tab].cta}</Link></Button>} />
      ) : (
        <div className="space-y-6">
          {visible.filter(([, , rows]) => rows.length).map(([key, title, rows]) => (
            <section key={key} className="space-y-3">
              {tab === "all" ? <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{title}</h2> : null}
              <div className="space-y-3">{rows}</div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
