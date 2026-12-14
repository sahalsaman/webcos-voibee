import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  MapPin,
  Star,
  Clock,
  CloudSun,
  Tag,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Gallery } from "@/components/trip/gallery";
import { TripCard } from "@/components/trip/trip-card";
import { BookingBox } from "@/components/booking/booking-box";
import { PackageEnquiryForm } from "@/components/trip/package-enquiry-form";
import { PackageServiceIcons, resolveIncludedServices } from "@/components/trip/package-service-icons";
import { PackageExperiences, PackageItinerary, PackageSectionNav, PackageStays } from "@/components/trip/package-itinerary";
import { PackageActions } from "@/components/trip/package-actions";
import { SafeStay } from "@/components/trip/safe-stay";
import { PackageContentsTabs } from "@/components/trip/package-contents-tabs";
import { TripThemeVisual } from "@/components/trip/trip-theme-visual";
import { JoinedTravellers } from "@/components/trip/joined-travellers";
import {
  getTripBySlug,
  getReviewsForTrip,
  getRelatedTrips,
} from "@/lib/data";
import { isCustomDateTripCategory, VIBE_CIRCLE_TRIP_CATEGORY_LABELS } from "@/lib/constants";
import { formatDate, tripDuration } from "@/lib/utils";

type Props = { params: Promise<{ slug: string }> };
const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://www.voibee.com";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const trip = await getTripBySlug(slug);
  if (!trip) return { title: "Package not found" };
  return {
    title: `${trip.title} | ${trip.destination} Tour Package`,
    description: trip.description?.slice(0, 160),
    keywords: [trip.title, `${trip.destination} packages`, `${trip.destination} tour package`, `${trip.destination} holiday package`, trip.category, ...trip.tags],
    alternates: { canonical: `/vibe-circles/${trip.slug}` },
    openGraph: {
      type: "website",
      url: `/vibe-circles/${trip.slug}`,
      title: `${trip.title} | ${trip.destination} Tour Package`,
      description: trip.description?.slice(0, 160),
      images: trip.images?.[0] ? [{ url: trip.images[0] }] : undefined,
    },
  };
}

export default async function TripDetailPage({ params }: Props) {
  const { slug } = await params;
  const trip = await getTripBySlug(slug);
  if (!trip) notFound();
  if (!VIBE_CIRCLE_TRIP_CATEGORY_LABELS.includes(trip.category as (typeof VIBE_CIRCLE_TRIP_CATEGORY_LABELS)[number])) notFound();

  const [reviews] = await Promise.all([
    getReviewsForTrip(trip._id),
  ]);

  const customDate = trip.holidayPackage ?? isCustomDateTripCategory(trip.category);
  const configuredDays = trip.durationDays || trip.itinerary.length;
  const { label: duration } = tripDuration(trip.startDate, trip.endDate, configuredDays, trip.durationNights);
  const scheduleLabel = duration;
  const includedServices = resolveIncludedServices(trip.includedServices, trip.inclusions);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["Product", "TouristTrip"],
        "@id": `${appUrl}/vibe-circles/${trip.slug}#package`,
        name: trip.title,
        description: trip.description,
        url: `${appUrl}/vibe-circles/${trip.slug}`,
        image: trip.images,
        category: "Travel Package",
        touristType: trip.category,
        brand: { "@type": "Brand", name: "Voibee Holidays" },
        hasPart: trip.itinerary.map((item) => ({ "@type": "TouristAttraction", name: `Day ${item.day}: ${item.title}`, description: item.description })),
        offers: {
          "@type": "Offer",
          url: `${appUrl}/vibe-circles/${trip.slug}`,
          price: trip.basePrice,
          priceCurrency: "INR",
          availability: customDate || trip.availableSeats > 0 ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
        },
        ...(trip.reviewCount > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: trip.rating, reviewCount: trip.reviewCount } } : {}),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: appUrl },
          { "@type": "ListItem", position: 2, name: "Voibee Vibe Circles", item: `${appUrl}/vibe-circles` },
          { "@type": "ListItem", position: 3, name: trip.title, item: `${appUrl}/packages/${trip.slug}` },
        ],
      },
    ],
  };

  return (
    <main className="min-h-screen bg-white pb-20 md:pb-0">
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
        <template
          data-structured-data="vibe-circle"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        />
        <section id="summary" className="mb-4 flex w-full items-center justify-between gap-4">

          <div className=" justify-between gap-4 sm:flex-row sm:items-start">
            <div className="flex items-start gap-4">
              <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">{trip.title}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                <span className="flex items-center gap-1">
                  <MapPin className="size-4 text-primary" /> {trip.destination}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="size-4 text-primary" /> {scheduleLabel}
                </span>
                {trip.climate ? <span className="flex items-center gap-1"><CloudSun className="size-4 text-primary" /> {trip.climate}</span> : null}
                {trip.rating > 0 ? (
                  <span className="flex items-center gap-1">
                    <Star className="size-4 fill-warning text-warning" />
                    {trip.rating.toFixed(1)} ({trip.reviewCount} reviews)
                  </span>
                ) : null}
              </div>
              </div>
            </div>
            {trip.rating > 0 ? <div className="hidden min-w-24 rounded-2xl border border-border bg-white p-3 text-center shadow-sm sm:block"><p className="text-xl font-extrabold">{trip.rating.toFixed(1)}</p><div className="my-1 flex justify-center"><Star className="size-4 fill-warning text-warning" /></div><p className="text-xs text-muted-foreground">{trip.reviewCount} reviews</p></div> : null}
          </div>

        <div className="hidden sm:block"><PackageActions slug={trip.slug} title={trip.title} /></div>
        </section>
        <Gallery images={trip.images} title={trip.title} />



     

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] py-7 sm:py-9">
          <div className="min-w-0 space-y-10">
        {/* Package summary */}
        <section id="summary" className="-mb-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{trip.category}</Badge>
            <Badge variant="outline">{trip.packageType ?? "Standard"} Category</Badge>
            {trip.climate ? <Badge variant="outline"><CloudSun className="size-3.5" /> {trip.climate}</Badge> : null}
            {trip.featured ? <Badge variant="accent">Featured</Badge> : null}
          </div>

          {includedServices.length ? <div className="mt-7"><h2 className="mb-3 text-base font-bold">Highlights</h2><PackageServiceIcons includedServices={includedServices} showcase /></div> : null}
   {/* Who already joined: fixed departures only, signed-in travellers only */}
        {!customDate ? <JoinedTravellers tripId={trip._id} variant="panel" /> : null}
   {/* Overview */}
        </section>
        <PackageSectionNav days={trip.itinerary ?? []} />
        <section id="overview" className="scroll-mt-32">
          <h2 className="mb-3 text-xl font-semibold">Overview</h2>
          <p className="whitespace-pre-line leading-relaxed text-muted-foreground">
            {trip.description || "Detailed overview coming soon."}
          </p>
          {trip.tags?.length ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {trip.tags.map((t) => (
                <Badge key={t} variant="secondary">
                  <Tag className="size-3" /> {t}
                </Badge>
              ))}
            </div>
          ) : null}
        </section>

            <section id="itinerary" className="scroll-mt-32">
              {trip.itinerary?.length ? <PackageItinerary days={trip.itinerary} startDate={customDate ? undefined : trip.startDate} addonActivities={trip.addonActivities} eyebrow="Day by day" heading="Itinerary" /> : null}
            </section>

            <PackageStays days={trip.itinerary ?? []} />
            <PackageExperiences days={trip.itinerary ?? []} />

            <PackageContentsTabs inclusions={trip.inclusions} exclusions={trip.exclusions} />

            {/* Reviews */}
            {reviews.length ? <section>
              <h2 className="mb-4 text-xl font-semibold">
                Reviews ({reviews.length})
              </h2>
              <div className="space-y-4">
                {reviews.map((r) => (
                  <div key={r._id} className="rounded-xl border border-border p-4">
                    <div className="flex items-center gap-3">
                      <Avatar src={r.user?.image} name={r.user?.name ?? "Traveler"} size={36} />
                      <div>
                        <p className="text-sm font-semibold">
                          {r.user?.name ?? "Traveler"}
                        </p>
                        <div className="flex">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className={`size-3.5 ${i < r.rating
                                  ? "fill-warning text-warning"
                                  : "text-muted-foreground/30"
                                }`}
                            />
                          ))}
                        </div>
                      </div>
                      <span className="ml-auto text-xs text-muted-foreground">
                        {formatDate(r.createdAt)}
                      </span>
                    </div>
                    {r.comment ? (
                      <p className="mt-3 text-sm text-muted-foreground">{r.comment}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            </section> : null}
          </div>

          {/* Right column — booking */}
          <aside>
            <BookingBox
              tripId={trip._id}
              destination={trip.destination}
              tripTitle={trip.title}
              slug={trip.slug}
              pricePerPerson={trip.basePrice}
              childPolicy={trip.childPolicy}
              ownPrice={trip.packagePrice ?? trip.basePrice}
              seasonalPrices={trip.seasonalPrices}
              addonActivities={trip.addonActivities}
              availableSeats={trip.availableSeats}
              startDate={trip.startDate}
              endDate={trip.endDate}
              pickupLocation={trip.pickupLocation}
              itinerary={trip.itinerary}
              addons={trip.addons}
              pickupMapUrl={trip.pickupMapUrl}
              pickupAirport={trip.pickupAirport}
              country={trip.country}
              durationDays={configuredDays}
              customDate={customDate}
              fixedPrice={trip.fixedPrice}
              rating={trip.rating}
              reviewCount={trip.reviewCount}
              visaRequired={trip.visaRequired}
              visaNote={trip.visaNote}
              visaDocuments={trip.visaDocuments}
              visaFee={trip.visaFee}
              permitRequired={trip.permitRequired}
              permitNote={trip.permitNote}
              permitDocuments={trip.permitDocuments}
              permitFee={trip.permitFee}
            />
            <div className="mt-5"><SafeStay /></div>
            <section className="mt-5 rounded-2xl border border-border bg-secondary/20 p-5"><h2 className="font-extrabold">Why book with Voibee Holidays?</h2><ul className="mt-4 space-y-3 text-sm font-semibold text-slate-700"><li className="flex gap-2"><span className="text-primary">•</span>10,000+ happy travellers</li><li className="flex gap-2"><span className="text-primary">•</span>Tours across the globe</li><li className="flex gap-2"><span className="text-primary">•</span>Experienced trip guides</li><li className="flex gap-2"><span className="text-primary">•</span>Verified stays and clear inclusions</li></ul></section>
            <PackageEnquiryForm packageTitle={trip.title} />
          </aside>
        </div>

    
      </div>
    </main>
  );
}
