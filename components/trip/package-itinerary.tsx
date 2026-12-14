"use client";

import Image from "next/image";
import { useState } from "react";
import {
  BedDouble, Binoculars, BusFront, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, Coffee, Cross, Droplets, Flame,
  GlassWater, Hotel, Luggage, MapPin, Soup, Sparkles, UserRound, Utensils, X,
} from "lucide-react";
import type { ActivityDTO, ActivityItem, ItineraryAsset, ItineraryHotel, ItineraryIconHighlight, ItineraryItem, ItineraryMeal, ItineraryTransport } from "@/types";
import { formatDate } from "@/lib/utils";

const FALLBACK_IMAGE = "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=900&q=75";
/** Hosts next/image may optimise (next.config.ts). Other links (e.g. AI-suggested) are shown unoptimised instead of crashing the page. */
const OPTIMISED_HOSTS = new Set(["res.cloudinary.com", "images.unsplash.com", "plus.unsplash.com", "images.pexels.com", "lh3.googleusercontent.com", "upload.wikimedia.org"]);
const MEALS: ItineraryMeal[] = ["breakfast", "lunch", "dinner"];

const ICON_HIGHLIGHTS: Record<ItineraryIconHighlight, { label: string; icon: typeof BusFront }> = {
  "ac-bus": { label: "AC Bus", icon: BusFront }, "non-ac-bus": { label: "Non-AC Bus", icon: BusFront }, car: { label: "Car", icon: BusFront }, xuv: { label: "XUV", icon: BusFront },
  "tempo-traveller": { label: "Tempo Traveller", icon: BusFront }, train: { label: "Train", icon: BusFront }, flight: { label: "Flight", icon: BusFront }, boat: { label: "Boat", icon: BusFront },
  transport: { label: "Transport", icon: BusFront }, breakfast: { label: "Breakfast", icon: Coffee }, lunch: { label: "Lunch", icon: Soup }, dinner: { label: "Dinner", icon: Utensils },
  "mineral-water": { label: "Mineral water", icon: Droplets }, "first-aid": { label: "First aid", icon: Cross }, "welcome-drink": { label: "Welcome drink", icon: GlassWater },
  "tour-manager": { label: "Tour manager", icon: UserRound }, campfire: { label: "Campfire", icon: Flame }, "luggage-assistance": { label: "Luggage assistance", icon: Luggage },
};

type AddonActivity = { activity_id: string | ActivityDTO; day?: number };

/* ---------- data helpers ---------- */

const asset = (value: unknown): ItineraryAsset | null => (typeof value === "object" && value !== null && "name" in value ? (value as ItineraryAsset) : null);
const activityOf = (value: unknown): ActivityDTO | null => (typeof value === "object" && value !== null && "title" in value ? (value as ActivityDTO) : null);

export function hotelView(option: ItineraryHotel) {
  const hotel = asset(option.hotel_id);
  const room = hotel?.rooms?.find((item) => String(item._id) === String(option.room_id ?? "")) ?? null;
  return {
    name: option.name || hotel?.name || "Hotel stay",
    image: option.image || hotel?.image || hotel?.images?.[0] || "",
    description: option.description || hotel?.description || "",
    place: [hotel?.city, hotel?.state].filter(Boolean).join(", "),
    room: option.roomName || room?.name || room?.category || "",
    roomDetails: [room?.bedType, room?.viewType].filter(Boolean).join(" · "),
    facilities: [...(hotel?.propertyHighlights ?? []), ...(hotel?.facilities ?? [])].filter((item, index, list) => item && list.indexOf(item) === index).slice(0, 6),
    mapUrl: hotel?.googleMapsUrl || "",
    temporary: !hotel,
    isDefault: Boolean(option.isDefault),
  };
}

function transportView(item: ItineraryTransport) {
  const vehicle = asset(item.vehicle_id);
  return {
    name: item.title || vehicle?.name || "Transport",
    image: vehicle?.image || "",
    description: item.description || vehicle?.description || "",
    type: vehicle?.vehicleType || "",
    seats: vehicle?.passengerCapacity || 0,
    facilities: [...(vehicle?.facilities ?? []), ...(vehicle?.amenities ?? [])].filter((value, index, list) => value && list.indexOf(value) === index).slice(0, 5),
  };
}

function activityView(item: ActivityItem | ActivityDTO) {
  const inventory = "title" in item ? item : activityOf(item.activity_id);
  const own = "title" in item ? null : item;
  return {
    name: own?.name || inventory?.title || "Activity",
    image: own?.image || inventory?.images?.[0] || "",
    description: own?.description || inventory?.shortDescription || inventory?.description || "",
    duration: inventory?.duration || "",
    highlights: (inventory?.highlights ?? []).slice(0, 3),
    meetingPoint: inventory?.meetingPoint || "",
  };
}

/** A day the agency left empty (no details, title missing or just "Day n") is not shown. */
export function dayHasContent(day: ItineraryItem) {
  const title = (day.title || "").trim();
  return Boolean((title && !/^day\s*\d+$/i.test(title)) || day.description?.trim() || day.specials?.length || day.iconHighlights?.length || day.highlights?.length || day.hotels?.length || day.transports?.length || day.meals?.length || day.sightseeing?.length || day.activity?.length);
}

function dayDate(startDate: string | undefined, index: number) {
  if (!startDate) return "";
  const date = new Date(startDate);
  if (Number.isNaN(date.getTime())) return "";
  date.setDate(date.getDate() + index);
  return formatDate(date.toISOString());
}

/* ---------- small UI pieces ---------- */

function Picture({ src, alt, sizes, className = "object-cover" }: { src?: string; alt: string; sizes: string; className?: string }) {
  const url = src || FALLBACK_IMAGE;
  let optimised = false;
  try { optimised = OPTIMISED_HOSTS.has(new URL(url).hostname); } catch { optimised = false; }
  return <Image src={optimised ? url : url.startsWith("http") ? url : FALLBACK_IMAGE} alt={alt} fill sizes={sizes} className={className} unoptimized={!optimised} />;
}

function Block({ icon: Icon, title, note, children }: { icon: typeof BusFront; title: string; note?: string; children: React.ReactNode }) {
  return <section className="rounded-xl border border-border/70 bg-secondary/20 p-3 sm:p-4">
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <span className="flex size-8 items-center justify-center rounded-lg bg-card text-primary shadow-sm"><Icon className="size-4" /></span>
      <h4 className="font-bold">{title}</h4>
      {note ? <span className="text-xs font-medium text-muted-foreground">{note}</span> : null}
    </div>
    {children}
  </section>;
}

function Chips({ items }: { items: string[] }) {
  if (!items.length) return null;
  return <div className="mt-2 flex flex-wrap gap-1.5">{items.map((item) => <span key={item} className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-slate-700">{item}</span>)}</div>;
}

function MediaCard({ image, title, icon: Icon, badge, meta, description, chips, footer }: {
  image?: string; title: string; icon: typeof BusFront; badge?: string; meta?: string[]; description?: string; chips?: string[]; footer?: React.ReactNode;
}) {
  // No photo (e.g. a temporary hotel): a compact card with an icon tile instead of a stock picture.
  return <div className={`grid gap-3 rounded-xl border border-border bg-card p-3 ${image ? "sm:grid-cols-[168px_1fr]" : "grid-cols-[48px_1fr] items-start"}`}>
    {image
      ? <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-secondary"><Picture src={image} alt={title} sizes="(max-width: 640px) 100vw, 168px" /></div>
      : <div className="flex size-12 items-center justify-center rounded-lg bg-secondary text-primary"><Icon className="size-5" /></div>}
    <div className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="flex min-w-0 items-center gap-2 font-bold">{image ? <Icon className="size-4 shrink-0 text-primary" /> : null}<span className="break-words">{title}</span></p>
        {badge ? <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">{badge}</span> : null}
      </div>
      {meta?.filter(Boolean).length ? <p className="mt-1 text-sm text-muted-foreground">{meta.filter(Boolean).join(" · ")}</p> : null}
      {description ? <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted-foreground">{description}</p> : null}
      <Chips items={chips ?? []} />
      {footer}
    </div>
  </div>;
}

function HighlightImages({ images }: { images: string[] }) {
  const [page, setPage] = useState(0);
  const perPage = 3;
  const pages = Math.ceil(images.length / perPage);
  if (!images.length) return null;
  const shown = images.slice(page * perPage, page * perPage + perPage);
  return <div>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{shown.map((image, index) => <div key={`${page}-${index}`} className={`relative aspect-[16/10] overflow-hidden rounded-xl bg-secondary ${index > 0 ? "hidden sm:block" : ""}`}><Picture src={image} alt="Day highlight" sizes="(max-width: 640px) 100vw, 260px" /></div>)}</div>
    {pages > 1 ? <div className="mt-2 flex items-center justify-end gap-2">
      <button type="button" aria-label="Previous images" onClick={() => setPage((current) => (current - 1 + pages) % pages)} className="flex size-8 items-center justify-center rounded-full border bg-background text-primary hover:bg-secondary"><ChevronLeft className="size-4" /></button>
      <span className="text-xs font-semibold text-muted-foreground">{page + 1} / {pages}</span>
      <button type="button" aria-label="Next images" onClick={() => setPage((current) => (current + 1) % pages)} className="flex size-8 items-center justify-center rounded-full border bg-background text-primary hover:bg-secondary"><ChevronRight className="size-4" /></button>
    </div> : null}
  </div>;
}

/* ---------- day-wise itinerary ---------- */

export function PackageItinerary({ days, startDate, addonActivities = [], eyebrow = "Day by day", heading = "Itinerary" }: {
  days: ItineraryItem[]; startDate?: string; addonActivities?: AddonActivity[]; eyebrow?: string; heading?: string;
}) {
  const shown = days.map((day, index) => ({ day, index })).filter(({ day }) => dayHasContent(day));
  const [open, setOpen] = useState<Set<number>>(() => new Set(shown.length ? [shown[0].index] : []));
  const allOpen = shown.every(({ index }) => open.has(index));
  if (!shown.length) return null;
  const toggle = (index: number) => setOpen((current) => { const next = new Set(current); if (next.has(index)) next.delete(index); else next.add(index); return next; });

  return <section>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-sm font-semibold text-primary">{eyebrow}</p><h2 className="mt-1 text-2xl font-bold">{heading}</h2></div>
      <button type="button" onClick={() => setOpen(allOpen ? new Set() : new Set(shown.map(({ index }) => index)))} className="rounded-full border border-border px-4 py-2 text-sm font-semibold text-primary hover:bg-secondary">
        {allOpen ? "Collapse all days" : "Expand all days"}
      </button>
    </div>
    <ol className="space-y-4">
      {shown.map(({ day, index }) => <ItineraryDay key={`${day.day}-${index}`} day={day} index={index} date={dayDate(startDate, index)} isLast={index === days.length - 1}
        addons={addonActivities.filter((item) => Number(item.day) === index + 1 && activityOf(item.activity_id)).map((item) => activityOf(item.activity_id) as ActivityDTO)}
        open={open.has(index)} onToggle={() => toggle(index)} />)}
    </ol>
  </section>;
}

function ItineraryDay({ day, index, date, isLast, addons, open, onToggle }: {
  day: ItineraryItem; index: number; date: string; isLast: boolean; addons: ActivityDTO[]; open: boolean; onToggle: () => void;
}) {
  const hotels = day.hotels ?? [];
  const transports = day.transports ?? [];
  const sightseeing = day.sightseeing ?? [];
  const activities = day.activity ?? [];
  const meals = day.meals ?? [];
  const images = (day.highlights ?? []).map((item) => item.image).filter(Boolean);
  const defaultHotel = hotels.find((item) => item.isDefault) ?? hotels[0];
  const summary = [
    defaultHotel ? `Stay: ${hotelView(defaultHotel).name}` : isLast && index > 0 ? "Departure day" : "",
    meals.length ? `${meals.length} meal${meals.length > 1 ? "s" : ""}` : "",
    sightseeing.length ? `${sightseeing.length} sightseeing` : "",
    activities.length ? `${activities.length} activit${activities.length > 1 ? "ies" : "y"}` : "",
  ].filter(Boolean);
  // Some packages put the whole day plan in the title ("Day 1: Arrival in Leh, …"): drop the repeated "Day n:" prefix.
  const title = (day.title || "").replace(/^\s*day\s*\d+\s*[:\-–.]\s*/i, "").trim() || `Day ${index + 1}`;
  const empty = title.length < 60 && !day.description && !images.length && !hotels.length && !transports.length && !meals.length && !sightseeing.length && !activities.length && !addons.length && !day.specials?.length && !day.iconHighlights?.length;

  return <li className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
    <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-4 text-left sm:gap-4 sm:px-5">
      <span className="flex size-11 shrink-0 flex-col items-center justify-center rounded-xl bg-primary text-primary-foreground"><span className="text-[10px] font-semibold uppercase leading-none">Day</span><span className="text-lg font-extrabold leading-tight">{index + 1}</span></span>
      <div className="min-w-0 flex-1">
        <h3 className="text-base font-bold text-slate-950 sm:text-lg">{title}</h3>
        <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground sm:text-sm">
          {date ? <span className="flex items-center gap-1"><CalendarDays className="size-3.5" />{date}</span> : null}
          {summary.map((item) => <span key={item}>{item}</span>)}
        </p>
      </div>
      <ChevronDown className={`size-5 shrink-0 text-primary transition-transform ${open ? "rotate-180" : ""}`} />
    </button>

    {open ? <div className="space-y-4 border-t border-border/70 p-4 sm:p-5">
      <HighlightImages images={images} />

      {day.description ? <div><p className="mb-1 text-xs font-semibold uppercase tracking-wider text-primary">Overview</p><p className="whitespace-pre-line leading-7 text-muted-foreground">{day.description}</p></div> : null}

      {day.specials?.length ? <div className="flex flex-wrap gap-2">{day.specials.map((item) => <span key={item} className="flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-sm font-semibold text-primary"><Sparkles className="size-3.5" />{item}</span>)}</div> : null}
      {day.iconHighlights?.length ? <div className="flex flex-wrap gap-2">{day.iconHighlights.map((key) => { const visual = ICON_HIGHLIGHTS[key]; if (!visual) return null; const Icon = visual.icon; return <span key={key} className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-1.5 text-sm font-semibold"><Icon className="size-4 text-primary" />{visual.label}</span>; })}</div> : null}

      {hotels.length ? <Block icon={Hotel} title={hotels.length > 1 ? "Hotel options" : "Hotel stay"} note={hotels.length > 1 ? "Choose your hotel while booking" : undefined}>
        <div className="space-y-3">{hotels.map((option, hotelIndex) => { const view = hotelView(option); return <MediaCard key={hotelIndex} image={view.image} title={view.name} icon={BedDouble}
          badge={hotels.length > 1 && (option === defaultHotel) ? "Included" : hotels.length > 1 ? "Option" : undefined}
          meta={[view.place, view.room ? `Room: ${view.room}` : "", view.roomDetails]} description={view.description} chips={view.facilities}
          footer={view.mapUrl ? <a href={view.mapUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"><MapPin className="size-3.5" />View on map</a> : null} />; })}</div>
      </Block> : null}

      {transports.length ? <Block icon={BusFront} title="Transport">
        <div className="space-y-3">{transports.map((item, itemIndex) => { const view = transportView(item); return <MediaCard key={itemIndex} image={view.image} title={view.name} icon={BusFront} meta={[view.type, view.seats ? `Up to ${view.seats} passengers` : ""]} description={view.description} chips={view.facilities} />; })}</div>
      </Block> : null}

      {meals.length ? <Block icon={Utensils} title="Meals">
        <div className="flex flex-wrap gap-2">{MEALS.map((meal) => { const included = meals.includes(meal); return <span key={meal} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold capitalize ${included ? "bg-success/10 text-success" : "bg-secondary text-muted-foreground line-through"}`}>{included ? <Check className="size-3.5" /> : <X className="size-3.5" />}{meal}</span>; })}</div>
      </Block> : null}

      {sightseeing.length ? <Block icon={Binoculars} title="Sightseeing">
        <div className="grid gap-3 sm:grid-cols-2">{sightseeing.map((place, placeIndex) => <div key={placeIndex} className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="relative aspect-[16/9] bg-secondary"><Picture src={place.image} alt={place.name} sizes="(max-width: 640px) 100vw, 320px" /></div>
          <div className="p-3"><p className="flex items-center gap-2 font-bold"><MapPin className="size-4 shrink-0 text-primary" />{place.name}</p>{place.description ? <p className="mt-1 line-clamp-3 text-sm leading-6 text-muted-foreground">{place.description}</p> : null}</div>
        </div>)}</div>
      </Block> : null}

      {activities.length ? <Block icon={Sparkles} title="Activities" note="Included in the package">
        <div className="space-y-3">{activities.map((item, activityIndex) => { const view = activityView(item); return <MediaCard key={activityIndex} image={view.image} title={view.name} icon={Sparkles}
          meta={[view.duration ? `Duration: ${view.duration}` : "", view.meetingPoint ? `Meet at ${view.meetingPoint}` : ""]} description={view.description} chips={view.highlights} />; })}</div>
      </Block> : null}

      {addons.length ? <Block icon={Sparkles} title="Optional add-on activities" note="Add them while booking">
        <div className="space-y-3">{addons.map((item) => { const view = activityView(item); return <MediaCard key={item._id} image={view.image} title={view.name} icon={Sparkles} badge="Add-on"
          meta={[view.duration ? `Duration: ${view.duration}` : ""]} description={view.description} chips={view.highlights} />; })}</div>
      </Block> : null}

      {empty ? <p className="text-sm text-muted-foreground">Day details will be updated soon.</p> : null}
    </div> : null}
  </li>;
}

/* ---------- package-level summaries ---------- */

/** "Where you'll stay": the included hotel per night, consecutive nights merged. */
export function PackageStays({ days }: { days: ItineraryItem[] }) {
  const stays: Array<{ from: number; to: number; option: ItineraryHotel; others: number }> = [];
  days.forEach((day, index) => {
    const hotels = day.hotels ?? [];
    const option = hotels.find((item) => item.isDefault) ?? hotels[0];
    if (!option) return;
    const view = hotelView(option);
    const last = stays[stays.length - 1];
    if (last && last.to === index && hotelView(last.option).name === view.name && hotelView(last.option).room === view.room) last.to = index + 1;
    else stays.push({ from: index + 1, to: index + 1, option, others: hotels.length - 1 });
  });
  if (!stays.length) return null;
  return <section id="hotels" className="scroll-mt-32">
    <h2 className="mb-4 text-xl font-semibold">Where you&apos;ll stay</h2>
    <div className="grid gap-3 sm:grid-cols-2">{stays.map((stay, index) => { const view = hotelView(stay.option); const nights = stay.to - stay.from + 1; return <div key={index} className="flex gap-3 rounded-xl border border-border bg-card p-3">
      {view.image ? <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-secondary"><Picture src={view.image} alt={view.name} sizes="80px" /></div> : <div className="flex size-20 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"><Hotel className="size-7" /></div>}
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">{stay.from === stay.to ? `Day ${stay.from}` : `Day ${stay.from}–${stay.to}`} · {nights} night{nights > 1 ? "s" : ""}</p>
        <p className="mt-0.5 font-bold">{view.name}</p>
        {[view.place, view.room].filter(Boolean).length ? <p className="text-sm text-muted-foreground">{[view.place, view.room].filter(Boolean).join(" · ")}</p> : null}
        {stay.others > 0 ? <p className="mt-1 text-xs font-medium text-primary">+{stay.others} more hotel option{stay.others > 1 ? "s" : ""}</p> : null}
      </div>
    </div>; })}</div>
  </section>;
}

/** All sightseeing and included activities of the package, tagged by day. */
export function PackageExperiences({ days }: { days: ItineraryItem[] }) {
  const items = days.flatMap((day, index) => [
    ...(day.sightseeing ?? []).map((place) => ({ day: index + 1, kind: "Sightseeing" as const, name: place.name, image: place.image, duration: "" })),
    ...(day.activity ?? []).map((item) => { const view = activityView(item); return { day: index + 1, kind: "Activity" as const, name: view.name, image: view.image, duration: view.duration }; }),
  ]);
  if (!items.length) return null;
  return <section id="experiences" className="scroll-mt-32">
    <h2 className="mb-4 text-xl font-semibold">Activities &amp; sightseeing</h2>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{items.map((item, index) => <div key={`${item.kind}-${index}`} className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="relative aspect-[4/3] bg-secondary"><Picture src={item.image} alt={item.name} sizes="(max-width: 640px) 50vw, 220px" />
        <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">Day {item.day}</span></div>
      <div className="p-2.5">
        <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-primary">{item.kind === "Sightseeing" ? <Binoculars className="size-3" /> : <Sparkles className="size-3" />}{item.kind}</p>
        <p className="mt-0.5 line-clamp-2 text-sm font-bold">{item.name}</p>
        {item.duration ? <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground"><Clock3 className="size-3" />{item.duration}</p> : null}
      </div>
    </div>)}</div>
  </section>;
}

/** Sticky jump links to the sections a package actually has. */
export function PackageSectionNav({ days, hasInclusions = true }: { days: ItineraryItem[]; hasInclusions?: boolean }) {
  const links = [
    { href: "#overview", label: "Overview", show: true },
    { href: "#itinerary", label: "Itinerary", show: days.some(dayHasContent) },
    { href: "#hotels", label: "Hotels", show: days.some((day) => day.hotels?.length) },
    { href: "#experiences", label: "Activities & sightseeing", show: days.some((day) => day.sightseeing?.length || day.activity?.length) },
    { href: "#inclusions", label: "Inclusions", show: hasInclusions },
  ].filter((link) => link.show);
  return <nav aria-label="Package sections" className="-mx-1 flex gap-1 overflow-x-auto border-b border-border px-1 py-2">
    {links.map((link) => <a key={link.href} href={link.href} className="shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-secondary hover:text-primary">{link.label}</a>)}
  </nav>;
}
