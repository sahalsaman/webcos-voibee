import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BadgeCheck, BedDouble, MapPin, Search, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { getDirectBookingHotels } from "@/lib/data";
import { destinationImage } from "@/lib/images";
import { withCountryParam } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Hotels & Stays",
  description: "Discover SafeStay verified hotels included in Voibee holiday packages across India and international destinations.",
};

type SP = Record<string, string | string[] | undefined>;
function one(value: string | string[] | undefined) { return Array.isArray(value) ? value[0] : value; }

export default async function HotelsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const params = await searchParams;
  const query = one(params.q)?.trim() ?? "";
  const country = one(params.c)?.toUpperCase();
  const hotels = await getDirectBookingHotels();
  const seen = new Set<string>();
  const properties = hotels.filter((hotel) => {
    const key = hotel.name.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    if (!query) return true;
    const supplier = typeof hotel.supplier === "object" && hotel.supplier ? hotel.supplier : null;
    return `${hotel.name} ${supplier?.city ?? ""} ${supplier?.country ?? ""} ${hotel.description}`.toLowerCase().includes(query.toLowerCase());
  });

  return (
    <main className="min-h-screen bg-white">
      <section className="relative overflow-hidden bg-slate-950 px-4 py-9 text-white sm:px-6 sm:py-16 lg:px-14 lg:py-20">
        <Image src="/hero-experience.webp" alt="Verified hotel stays" fill priority sizes="100vw" className="object-cover opacity-35" />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/50 via-slate-950/20 to-primary/0" />
        <div className="relative mx-auto max-w-7xl sm:px-8">
          <div className="max-w-3xl">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-secondary sm:text-sm"><ShieldCheck className="size-4" />SafeStay™ by Voibee</p>
            <h1 className="mt-2 text-3xl font-extrabold leading-tight tracking-tight sm:mt-3 sm:text-5xl">Verified stays for better journeys</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-white/80 sm:mt-4 sm:text-lg sm:leading-7">Explore hotels that tenants have enabled for direct booking through Voibee.</p>
          </div>
          <form className="mt-6 flex max-w-3xl flex-col gap-2 rounded-2xl bg-white p-2.5 shadow-2xl sm:mt-8 sm:flex-row sm:gap-3 sm:p-3" action="/hotels">
            {country ? <input type="hidden" name="c" value={country} /> : null}
            <label className="flex min-w-0 flex-1 items-center gap-3 rounded-xl bg-slate-50 px-4 text-slate-900"><MapPin className="size-5 shrink-0 text-primary" /><span className="sr-only">Search property or destination</span><input name="q" defaultValue={query} placeholder="Search hotel or destination" className="h-12 w-full bg-transparent text-base font-medium sm:text-sm outline-none placeholder:text-slate-400" /></label>
            <Button type="submit" size="lg" className="h-12 rounded-xl px-6"><Search className="size-4" />Search stays</Button>
          </form>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-7 sm:px-6 sm:py-14 lg:px-8">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4 sm:mb-7"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-primary sm:text-sm">SafeStay collection</p><h2 className="mt-1 text-2xl font-extrabold leading-tight sm:mt-2 sm:text-3xl">{query ? `Stays matching “${query}”` : "Hotels available for direct booking"}</h2><p className="mt-2 text-muted-foreground">{properties.length} {properties.length === 1 ? "property" : "properties"} found</p></div>{query ? <Button asChild variant="outline"><Link href={withCountryParam("/hotels", country)}>Clear search</Link></Button> : null}</div>

        {properties.length ? <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{properties.map((hotel) => { const supplier = typeof hotel.supplier === "object" && hotel.supplier ? hotel.supplier : null; const location = [supplier?.city, supplier?.country].filter(Boolean).join(", "); return <article key={hotel._id} className="group overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition hover:-translate-y-1 hover:shadow-xl"><div className="relative aspect-[16/10] overflow-hidden bg-secondary"><Image src={hotel.image || destinationImage(supplier?.city || "India")} alt={hotel.name} fill sizes="(max-width: 768px) 100vw, 33vw" className="object-cover transition duration-500 group-hover:scale-105" /><span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-extrabold text-primary shadow-md"><BadgeCheck className="size-4" />Direct booking</span></div><div className="p-5">{location ? <p className="flex items-center gap-1.5 text-sm font-semibold text-primary"><MapPin className="size-4" />{location}</p> : null}<h3 className="mt-2 text-xl font-extrabold">{hotel.name}</h3>{hotel.rooms?.some((room) => room.price > 0) ? <p className="mt-2 font-bold text-primary">Starting from ₹{Math.min(...hotel.rooms.filter((room) => room.price > 0).map((room) => room.price)).toLocaleString("en-IN")} / night</p> : <p className="mt-2 text-sm text-muted-foreground">Room rates on request</p>}{hotel.description ? <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">{hotel.description}</p> : null}<Button asChild className="mt-5 w-full"><Link href={`/hotels/${hotel._id}`}>View rooms &amp; book</Link></Button></div></article>; })}</div> : <EmptyState icon={BedDouble} title="No direct-booking hotels found" description="Try another hotel name or destination." />}
      </section>

      <section className="border-y border-border bg-slate-50 px-4 py-7 sm:px-6 sm:py-12 lg:px-8"><div className="mx-auto grid max-w-7xl gap-5 sm:gap-8 md:grid-cols-3 [&>div]:grid [&>div]:grid-cols-[auto_1fr] [&>div]:gap-x-3 md:[&>div]:block [&_h2]:mt-0 [&_h2]:text-base md:[&_h2]:mt-3 md:[&_h2]:text-xl [&_p]:col-start-2 [&_p]:mt-1 md:[&_p]:mt-2 [&_svg]:row-span-2 [&_svg]:size-6 md:[&_svg]:size-7"><div><ShieldCheck className="size-7 text-primary" /><h2 className="mt-3 text-xl font-extrabold">SafeStay™ reviewed</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">Property identity and package stay details are reviewed before they receive the verified badge.</p></div><div><Sparkles className="size-7 text-primary" /><h2 className="mt-3 text-xl font-extrabold">Clear stay details</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">See the property, room or meal information supplied with each package itinerary.</p></div><div><BadgeCheck className="size-7 text-primary" /><h2 className="mt-3 text-xl font-extrabold">Voibee support</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">Our team helps resolve confirmed-stay differences during your journey.</p></div></div></section>
    </main>
  );
}
