import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Compass } from "lucide-react";
import { VibeCircleCard } from "@/components/trip/vibe-circle-card";
import { TripFilters } from "@/components/trip/trip-filters";
import { ThemeFilter } from "@/components/trip/theme-filter";
import { SearchBar } from "@/components/home/search-bar";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { getTripCategoryCounts, getTrips } from "@/lib/data";
import { destinationImage } from "@/lib/images";
import { VIBE_CIRCLE_TRIP_CATEGORIES, VIBE_CIRCLE_TRIP_CATEGORY_LABELS } from "@/lib/constants";

type SP = Record<string, string | string[] | undefined>;

export const metadata: Metadata = {
  title: "Voibee Vibe Circles",
  description: "Discover work escape, senior-care journeys, accessible holidays and bespoke private travel packages.",
};

function str(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function VibeCirclesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(str(sp.page)) || 1);
  const requestedCategory = str(sp.category);
  const selectedCategory = VIBE_CIRCLE_TRIP_CATEGORY_LABELS.includes(requestedCategory as (typeof VIBE_CIRCLE_TRIP_CATEGORY_LABELS)[number])
    ? requestedCategory
    : undefined;
  const tripFilters = {
    q: str(sp.q),
    destination: str(sp.destination),
    country: str(sp.country),
    category: selectedCategory,
    categories: VIBE_CIRCLE_TRIP_CATEGORY_LABELS,
    startDate: str(sp.startDate),
    endDate: str(sp.endDate),
    minPrice: str(sp.minPrice) ? Number(str(sp.minPrice)) : undefined,
    maxPrice: str(sp.maxPrice) ? Number(str(sp.maxPrice)) : undefined,
  };
  const [result, categoryCounts] = await Promise.all([
    getTrips({
      ...tripFilters,
      sort: (str(sp.sort) as "newest" | "price-asc" | "price-desc" | "rating") || "newest",
      page,
      pageSize: 9,
    }),
    getTripCategoryCounts(tripFilters),
  ]);

  const linkParams: Record<string, string> = {};
  for (const key of ["q", "destination", "country", "category", "startDate", "endDate", "minPrice", "maxPrice", "sort", "view", "compare", "c"]) {
    const value = key === "category" ? selectedCategory : str(sp[key]);
    if (value) linkParams[key] = value;
  }

  return (
    <main className="min-h-screen bg-white">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-10 pt-4 sm:pt-6">
         <header className="relative mb-0 rounded-3xl bg-slate-950 px-4 pb-12 pt-7 text-white shadow-xl sm:rounded-[28px] sm:mb-22 sm:px-10 sm:py-16 lg:px-12 z-10"> <Image src={destinationImage("Rishikesh")} alt="Voibee Vibe Circles" fill priority className="object-cover rounded-[28px]" />
          <div className="absolute inset-0 bg-slate-950/65 rounded-[28px]" />
          <div className="relative mx-auto max-w-3xl text-center">
            <h1 className="text-2xl font-extrabold leading-tight sm:text-5xl">Voibee Vibe Circles</h1>
            <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-white/85 sm:mt-3 sm:text-base">
              Community, senior-care, accessible and bespoke private journeys designed around the way you want to travel.
            </p>
            <div className="mt-4 text-left sm:mt-7"><SearchBar basePath="/vibe-circles" /></div>
          
          </div>  
          <div className="absolute left-2 right-2 z-40 mt-5 text-left sm:left-10 sm:right-10 lg:left-12 lg:right-12">
              <ThemeFilter
                basePath="/vibe-circles"
                selectedCategory={selectedCategory ?? ""}
                categoryCounts={categoryCounts}
                totalCount={Object.values(categoryCounts).reduce((sum, count) => sum + count, 0)}
                categories={VIBE_CIRCLE_TRIP_CATEGORIES}
                fitContent
              />
            </div>
        </header>

<div className="mt-20 sm:mt-40 lg:mt-0"></div>
        <TripFilters
          key={JSON.stringify(linkParams)}
          basePath="/vibe-circles"
          initialFilters={{
            q: str(sp.q) ?? "",
            destination: str(sp.destination) ?? "",
            category: selectedCategory ?? "",
            startDate: str(sp.startDate) ?? "",
            endDate: str(sp.endDate) ?? "",
            minPrice: str(sp.minPrice) ?? "",
            maxPrice: str(sp.maxPrice) ?? "",
            sort: str(sp.sort) ?? "newest",
            view: str(sp.view) ?? "grid",
            compare: str(sp.compare) ?? "",
          }}
        />

        {result.items.length ? (
          <>
            <div className="grid gap-x-6 gap-y-9 sm:grid-cols-2 xl:grid-cols-4">
              {result.items.map((trip) => <VibeCircleCard key={trip._id} trip={trip} />)}
            </div>
            <Pagination base="/vibe-circles" params={linkParams} page={result.page} totalPages={result.totalPages} />
          </>
        ) : (
          Object.keys(linkParams).some((key) => key !== "c") ? (
            <EmptyState
              icon={Compass}
              title="No Vibe Circle packages match your filters"
              description="Try another destination, travel date or budget."
              action={<Button asChild variant="default"><Link href="/vibe-circles">Clear filters</Link></Button>}
            />
          ) : (
            <EmptyState
              icon={Compass}
              title="Vibe Circle journeys are coming soon"
              description="Community, senior-care, accessible and private journeys are being prepared. Explore our holiday packages meanwhile."
              action={<Button asChild variant="default"><Link href="/packages">Explore packages</Link></Button>}
            />
          )
        )}
      </div>
    </main>
  );
}
