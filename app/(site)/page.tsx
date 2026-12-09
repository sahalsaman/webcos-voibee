import Link from "next/link";
import Image from "next/image";
import {
  Compass,
  ArrowRight,
  Users,
  Camera,
  Share2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { TripCard } from "@/components/trip/trip-card";
import { VibeCircleCard } from "@/components/trip/vibe-circle-card";
import { OfferCarousel, type OfferSlide } from "@/components/home/offer-carousel";
import { ServiceTiles } from "@/components/home/service-tiles";
import { SearchBar } from "@/components/home/search-bar";
import { ExpandableText, SwipeRow } from "@/components/home/swipe-row";
import { getHomeDestinations, getOfferCards, getTrips } from "@/lib/data";
import { destinationImage } from "@/lib/images";
import { normalizePackageHref, withCountryParam as hrefWithCountry } from "@/lib/utils";
import { VIBE_CIRCLE_TRIP_CATEGORY_LABELS, type TripCategory } from "@/lib/constants";
import type { OfferCardDTO } from "@/types";
import { DestinationCollage } from "@/components/home/destination-collage";
import { ThemeCarousel } from "@/components/home/theme-carousel";
import { DestinationSwitcher } from "@/components/site/destination-switcher";
import { HideInNativeApp } from "@/components/site/hide-in-native-app";

// Re-fetch featured packages from the DB at most once a minute.
export const revalidate = 60;

const TESTIMONIALS = [
  {
    name: "Aarav Mehta",
    role: "Traveler · Manali",
    date: "24 July, 2026",
    rating: "4.3/5",
    accent: "#0d4884",
    text: "Booking was effortless and the package exceeded expectations. The itinerary was clear, comfortable and exactly what we wanted.",
  },
  {
    name: "Neha Iyer",
    role: "Traveler · Goa",
    date: "24 July, 2026",
    rating: "4.8/5",
    accent: "#a40860",
    text: "The whole package felt smooth from the first search to the final day. Loved having support whenever we needed it.",
  },
  {
    name: "Sara Khan",
    role: "Traveler · Dubai",
    date: "24 July, 2026",
    rating: "4.6/5",
    accent: "#b57d22",
    text: "Voibee made comparing packages easy, and the booking details were transparent before we paid.",
  },
] as const;

const TRIP_THEME_DETAILS = [
  // { name: "Holiday Package", image: "/theme-holiday.webp", description: "Classic escapes" },
  { name: "Honeymoon", image: "/theme-honeymoon.webp", description: "Romantic getaways" },
  { name: "Family", image: "/theme-family.webp", description: "Fun for every age" },
  { name: "Group Trip", image: "/theme-group.webp", description: "Better together" },
  { name: "Wellness", image: "/theme-wellness.webp", description: "Rest and recharge" },
  { name: "Spiritual", image: "/theme-spiritual.webp", description: "Meaningful journeys" },
  { name: "Festival", image: "/theme-festival.webp", description: "Celebrate the world" },
] satisfies Array<{
  name: TripCategory;
  image: string;
  description: string;
}>;

type SP = Record<string, string | string[] | undefined>;

function str(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  const sp = await searchParams;
  const country = str(sp.c)?.toUpperCase();
  const [normalPackages, homeDestinations, offerCards, vibeCircles] = await Promise.all([
    getTrips({
      excludeCategories: VIBE_CIRCLE_TRIP_CATEGORY_LABELS,
      pageSize: 6,
      sort: "newest",
    }),
    getHomeDestinations(country),
    getOfferCards(country, 4),
    getTrips({ categories: VIBE_CIRCLE_TRIP_CATEGORY_LABELS, pageSize: 4, sort: "newest" }),
  ]);
  const offers: OfferSlide[] = offerCards.map((offer) => toOfferSlide(offer, country));
  const domesticDestinations = homeDestinations.domestic.slice(0, 6);
  const internationalDestinations = homeDestinations.international.slice(0, 6);

  return (
    <main className="min-h-screen bg-white">
      {/* Phones: search first, then quick links, then the banner (search sits inside the banner from sm up). */}
      <div className="bg-gradient-to-b from-secondary/55 via-secondary/20 to-white px-4 pb-1 pt-5 sm:hidden">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary/80">Escape · Explore · Belong</p>
        <p className="mt-1 text-[26px] font-extrabold leading-tight tracking-tight text-slate-950">Where to next?</p>
        <div className="mt-3"><SearchBar variant="compact" /></div>
      </div>
      <ServiceTiles country={country} />
      <OfferCarousel offers={offers} />

      {/* ---------------- Stats ---------------- */}
      {/* <section className="mx-auto -mt-10 max-w-6xl px-4 sm:px-6 lg:px-8">
        <Card className="glass">
          <CardContent className="grid grid-cols-2 gap-6 p-6 md:grid-cols-4">
            {statCards.map((s) => (
              <div key={s.label} className="text-center">
                <p className="text-2xl font-extrabold text-primary sm:text-3xl">
                  {formatCompact(s.value)}
                  {s.value > 0 ? "+" : ""}
                </p>
                <p className="text-xs text-muted-foreground sm:text-sm">{s.label}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </section> */}

      {/* ---------------- Popular destinations ---------------- */}
      <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-12 lg:px-8">
        <div className="mb-5 flex items-end justify-between gap-4 sm:mb-8">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.16em] text-primary">Explore more</p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">Trending Holiday Destinations</h2>
          </div>
          <Button asChild variant="outline" className="hidden sm:flex"><Link href={hrefWithCountry("/destinations", country)}>View all <ArrowRight className="size-4" /></Link></Button>
        </div>
        {domesticDestinations.length || internationalDestinations.length ? (
          <DestinationSwitcher
            className="space-y-5"
            hasIndia={domesticDestinations.length > 0}
            hasGlobal={internationalDestinations.length > 0}
            indiaLabel="Domestic"
            india={<DestinationCollage destinations={domesticDestinations} country="IN" />}
            global={<DestinationCollage destinations={internationalDestinations} country="INTL" />}
          />
        ) : null}
        <Button asChild variant="outline" className="mt-6 w-full sm:hidden"><Link href={hrefWithCountry("/destinations", country)}>View all destinations <ArrowRight className="size-4" /></Link></Button>
      </section>

      {/* ---------------- Package themes ---------------- */}
      <section className="bg-white py-6 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto mb-5 max-w-2xl text-left sm:mb-9 sm:text-center">
            <p className="text-sm font-bold uppercase tracking-[0.16em] text-primary">Find your kind of holiday</p>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">Choose the trip mood that fits you</h2>
            <p className="mt-2 hidden text-sm leading-6 text-slate-500 sm:block sm:text-base">Pick a travel style and discover packages selected around the experience you want.</p>
          </div>
          <ThemeCarousel themes={TRIP_THEME_DETAILS} country={country} />
        </div>
      </section>

      {/* ---------------- Featured packages ---------------- */}
      <section className="bg-white py-6 sm:py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-5 flex items-end justify-between gap-4 [&>div]:mb-0">
            <SectionHeading
              title="Trending packages this season"
              subtitle="Our most-loved packages, ready to book."
              align="left"
            />
            <Button asChild variant="outline" className="hidden sm:flex">
              <Link href="/packages">
                View all <ArrowRight className="size-4" />
              </Link>
            </Button>
            <Link href="/packages" className="flex shrink-0 items-center gap-1 pb-1 text-sm font-semibold text-primary sm:hidden">See all <ArrowRight className="size-4" /></Link>
          </div>

        {normalPackages.items.length > 0 ? (
            <SwipeRow label="Trending packages" className="sm:mx-0 sm:grid sm:snap-none sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3" itemClassName="sm:w-auto">
              {normalPackages.items.map((trip) => (
                <TripCard key={trip._id} trip={trip} compact />
              ))}
            </SwipeRow>
          ) : (
            <EmptyState
              icon={Compass}
              title="No packages published yet"
              description="Once the operator publishes packages (or you run the seed script), they'll appear here."
              action={
                <Button asChild variant="default">
                  <Link href="/packages">Browse packages</Link>
                </Button>
              }
            />
          )}
        </div>
      </section>

      {/* ---------------- Voibee Vibe Circles ---------------- */}
      <section className="py-6 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-4 flex sm:mb-8 items-end justify-between gap-4 [&>div]:mb-0">
            <SectionHeading
              eyebrow="Travel your way"
              title="Voibee Vibe Circles"
              subtitle="Purposeful journeys, new connections and experiences made for every kind of traveller."
              align="left"
            />
            <Button asChild variant="outline" className="hidden sm:flex">
              <Link href={hrefWithCountry("/vibe-circles", country)}>Explore circles <ArrowRight className="size-4" /></Link>
            </Button>
          </div>
          {vibeCircles.items.length ? (
            <div className="grid gap-x-6 gap-y-9 sm:grid-cols-2 xl:grid-cols-4">
              {vibeCircles.items.map((trip) => <VibeCircleCard key={trip._id} trip={trip} />)}
            </div>
          ) : (
            <>
              <div className="hidden rounded-2xl border border-dashed border-primary/25 bg-white/70 p-8 text-center text-sm text-slate-600 sm:block">
                New Vibe Circle journeys are coming soon.
              </div>
              <Link href={hrefWithCountry("/vibe-circles", country)} className="flex items-center gap-3 rounded-2xl border border-primary/15 bg-primary/5 p-4 sm:hidden">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white text-primary shadow-sm"><Users className="size-5" /></span>
                <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-900">Group journeys coming soon</span><span className="block text-xs text-slate-500">Find travel buddies who share your vibe</span></span>
                <ArrowRight className="size-5 shrink-0 text-primary" />
              </Link>
            </>
          )}
          <Button asChild variant="outline" className={vibeCircles.items.length ? "mt-7 w-full sm:hidden" : "hidden"}>
            <Link href={hrefWithCountry("/vibe-circles", country)}>Explore Voibee Vibe Circles <ArrowRight className="size-4" /></Link>
          </Button>
        </div>
      </section>

      <HideInNativeApp>
      {/* ---------------- Moments ---------------- */}
      <section className="overflow-hidden bg-secondary/35 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <div className="mx-auto grid max-w-7xl gap-6 sm:gap-10 lg:grid-cols-[0.82fr_1.18fr] lg:items-center">
          <div className="max-w-xl lg:pr-8">
            <SectionHeading
              eyebrow="Join our travel community"
              title="Moments from the road"
              description="Check out special moments from our travel buddies who share the same passion for adventures and expertly-designed packages."
              align="left"
              titleSize="lg"
            />
            
            <div className="mt-5 flex flex-wrap gap-3 sm:mt-7">
              <Button asChild size="lg" variant="default" className="h-11 flex-1 rounded-full px-6 sm:flex-none">
                <a href="https://www.instagram.com/voibee_" target="_blank" rel="noreferrer"><Camera className="size-5" /> Instagram</a>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 flex-1 rounded-full px-6 sm:flex-none">
                <a href="https://www.facebook.com/voibee" target="_blank" rel="noreferrer"><Share2 className="size-5" /> Facebook</a>
              </Button>
            </div>
          </div>
          <div className="relative min-h-[240px] sm:min-h-[520px] lg:min-h-[600px]">
            <Image
        src="/moments-road-premium.webp"
        alt="Voibee travelers enjoying a premium Kerala road trip"
              fill
              sizes="(min-width: 1024px) 720px, 100vw"
        className="object-contain object-center"
            />
          </div>
        </div>
      </section>

      {/* ---------------- Why Voibee ---------------- */}
      <section id="why" className="scroll-mt-32 px-4 py-5 sm:px-6 sm:py-12 lg:px-8">
        <div className="mx-auto max-w-7xl rounded-2xl border border-border/60 bg-white px-1 py-3 shadow-sm sm:border-0 sm:px-4 sm:py-6 sm:shadow-none lg:px-6">
          {/* <div className="text-center">
            <p className="text-xs font-black uppercase tracking-[0.24em] text-primary">The Voibee advantage</p>
            <h2 className="mt-2 text-3xl font-black tracking-tight text-slate-900 dark:text-white sm:text-4xl">
              Why travellers choose Voibee
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400 sm:text-base">
              Thoughtful planning, dependable support and travel experiences designed around you.
            </p>
          </div> */}

          <div className="grid grid-cols-4 gap-1 sm:grid-cols-2 sm:gap-x-8 sm:gap-y-8 lg:grid-cols-4 lg:gap-x-12">
            <WhyStat image="/benefit-customisation.png" value="100%" label="Customisation" />
            <WhyStat image="/benefit-concierge.png" value="24×7" label="Travel concierge" />

            {/* <div className="order-first col-span-2 mb-2 flex min-h-40 flex-col items-center justify-center px-5 py-5 text-center lg:order-none lg:col-span-1 lg:mb-0">
              <div className="flex items-center gap-3 text-primary">
                <Award className="size-10 text-amber-300" strokeWidth={1.6} />
                <span className="text-[11px] font-black uppercase tracking-[0.22em] text-muted-foreground">Recognised for</span>
                <Award className="size-10 scale-x-[-1] text-amber-300" strokeWidth={1.6} />
              </div>
              <p className="mt-3 max-w-xs text-lg font-extrabold leading-snug text-foreground sm:text-xl">
                Curated holidays across India &amp; beyond
              </p>
              <span className="mt-4 h-1 w-12 rounded-full bg-amber-300" />
            </div> */}

            <WhyStat image="/benefit-happy-travellers.png" value="150K+" label="Happy travellers" />
            <WhyStat image="/benefit-visa-success.png" value="95%" label="Visa success" />
          </div>
        </div>
      </section>

      {/* ---------------- Testimonials ---------------- */}
      <section className="bg-white px-4 py-6 sm:px-6 sm:py-12 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <h2 className="sr-only">Loved by Voibee travellers</h2>
          <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-5 sm:gap-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-12">
            <div className="flex items-center justify-center gap-3 text-center sm:flex-col sm:gap-0">
              <p className="text-xl font-black uppercase tracking-tight text-slate-950 sm:text-3xl">Excellent</p>
              <ReviewStars className="justify-center text-2xl sm:mt-2 sm:text-4xl" />
              <p className="hidden text-sm font-medium text-slate-700 sm:mt-2 sm:block">Loved by our travellers</p>
              <GoogleWordmark className="justify-center sm:mt-4" />
            </div>

            <SwipeRow label="Traveller reviews" className="sm:mx-0 sm:gap-4 sm:px-0" itemClassName="sm:w-[300px]" dotsClassName="lg:hidden">
              {TESTIMONIALS.map((testimonial) => (
                <article
                  key={testimonial.name}
                  className="flex h-full min-h-[220px] flex-col rounded-2xl bg-slate-50 p-5"
                >
                  <div className="flex items-start gap-3">
                    <span
                      className="flex size-11 shrink-0 items-center justify-center rounded-full text-base font-bold text-white"
                      style={{ backgroundColor: testimonial.accent }}
                    >
                      {testimonial.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-black uppercase tracking-tight text-slate-950">{testimonial.name}</p>
                      <p className="mt-0.5 text-sm text-slate-500">{testimonial.date}</p>
                    </div>
                    <GoogleWordmark compact />
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <ReviewStars />
                    <span className="flex size-4 items-center justify-center rounded-full bg-[#4285f4] text-[11px] font-black text-white">✓</span>
                  </div>
                  <ExpandableText text={testimonial.text} className="mt-3 text-base font-medium leading-6 text-slate-900" />
                </article>
              ))}
            </SwipeRow>
          </div>
        </div>
      </section>

      {/* ---------------- Final CTA ---------------- */}
      <section className="px-4 py-6 sm:px-6 sm:py-20 lg:px-8">
        <div className="mx-auto grid max-w-7xl overflow-hidden rounded-2xl border border-border  shadow-xl shadow-slate-950/10 lg:grid-cols-[1fr_420px] bg-primary">
          <div className="p-6 sm:p-10 lg:p-12 text-secondary">
            <Badge variant="secondary" className="mb-5 w-fit">
              <Users className="size-3.5" /> Travel buddies are waiting
            </Badge>
            <h2 className="max-w-2xl text-2xl font-extrabold leading-tight sm:text-4xl lg:text-5xl">
              Start traveling together
            </h2>
            <p className="mt-4 max-w-2xl text-base leading-7 text-secondry sm:text-lg">
              Join group packages, choose custom-date experiences, or plan your own escape with like-minded TripMates.
            </p>
            <div className="mt-6 grid gap-3 sm:mt-7 sm:flex sm:flex-wrap">
              <Button asChild size="lg" variant="secondary">
                <Link href={hrefWithCountry("/packages", country)}>
                  Join the community <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href={hrefWithCountry("/destinations", country)}>
                  Explore destinations
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
      </HideInNativeApp>
    </main>
  );
}

function WhyStat({ image, value, label }: { image: string; value: string; label: string }) {
  return (
    <div className="group flex flex-col items-center justify-start px-0.5 py-1 text-center transition duration-300 hover:-translate-y-1 sm:min-h-44 sm:justify-center sm:px-3 sm:py-5">
      <Image src={image} alt="" width={80} height={80} className="size-10 object-contain sm:size-20" />
      <p className="mt-1.5 text-lg font-black leading-none tracking-tight text-slate-950 sm:mt-4 sm:text-4xl">{value}</p>
      <p className="mt-1 text-xs font-semibold leading-tight text-slate-700 sm:mt-2 sm:text-base">{label}</p>
    </div>
  );
}

function ReviewStars({ className = "" }: { className?: string }) {
  return <span aria-label="Five star review" className={`flex gap-0.5 text-lg leading-none text-[#fbbc04] ${className}`}>{"★★★★★"}</span>;
}

function GoogleWordmark({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  if (compact) {
    return <span aria-label="Google review" className="text-2xl font-black leading-none"><span className="text-[#4285f4]">G</span></span>;
  }

  return (
    <span aria-label="Google reviews" className={`flex text-3xl font-black tracking-tight ${className}`}>
      <span className="text-[#4285f4]">G</span><span className="text-[#ea4335]">o</span><span className="text-[#fbbc04]">o</span><span className="text-[#4285f4]">g</span><span className="text-[#34a853]">l</span><span className="text-[#ea4335]">e</span>
    </span>
  );
}

// function TrustReviewStrip() {
//   return (
//     <section className=" ">
//       <div className=" grid  gap-12 px-4 py-5  lg:grid-cols-[1.15fr_0.95fr_auto] lg:items-center pt-16">
   
//           <div>       
//             <div className="flex -space-x-2.5">
//             {TRUST_AVATARS.map((avatar) => (
//               <span
//                 key={avatar.initials}
//                 className={`${avatar.className} flex size-6 items-center justify-center rounded-full border-2 border-card text-[10px] font-bold text-white shadow-sm sm:size-7`}
//               >
//                 {avatar.initials}
//               </span>
//             ))}
//           </div>
//             <div className="flex items-center gap-1.5 text-warning">
//               {Array.from({ length: 5 }).map((_, index) => (
//                 <Star key={index} className="size-3 fill-current sm:size-4" />
//               ))}
//               <span className="ml-1.5 text-sm font-extrabold text-foreground sm:text-base">4.7/5.0</span>
//             </div>
//             <p className="mt-1 text-xs font-semibold text-foreground sm:text-xs">200,000+ active travellers worldwide</p>
//           </div>

//         <div>
//           <div className="flex items-center gap-2">
//             <Star className="size-5 fill-[#00b67a] text-[#00b67a]" />
//             <span className="text-lg font-bold text-foreground">Trustpilot</span>
//           </div>
//           <div className="mt-1.5 flex items-center gap-2.5">
//             <div className="flex gap-1">
//               {Array.from({ length: 5 }).map((_, index) => (
//                 <span key={index} className="flex size-5 items-center justify-center bg-[#00b67a] text-white sm:size-6">
//                   <Star className="size-4 fill-current" />
//                 </span>
//               ))}
//             </div>
//             <span className="text-sm font-extrabold text-foreground sm:text-base">4.5/5.0</span>
//           </div>
//           <p className="mt-1 text-xs font-semibold text-foreground sm:text-xs">100% happy travel buddies</p>
//         </div>

//         <div className="flex items-center gap-4 rounded-xl px-5 py-3 shadow-sm lg:min-w-[245px]">
//           <span className="text-5xl font-extrabold leading-none">
//             <span className="text-[#4285f4]">G</span>
//           </span>
//           <div>
//             <p className="text-sm text-muted-foreground sm:text-base">Google Reviews</p>
//             <div className="flex items-center gap-2">
//               <span className="text-lg font-extrabold text-foreground">4.8</span>
//               <div className="flex text-[#ff5a1f]">
//                 {Array.from({ length: 5 }).map((_, index) => (
//                   <Star key={index} className="size-4 fill-current" />
//                 ))}
//               </div>
//             </div>
//           </div>
//         </div>
//       </div>
//     </section>
//   );
// }

function SectionHeading({
  eyebrow,
  title,
  subtitle,
  description,
  align = "center",
  titleSize="normal"
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  description?:string;
  align?: "center" | "left";
  titleSize?:string
}) {
  return (
    <div className={`mb-8 ${align === "center" ? "text-center" : ""}`}>
      {eyebrow ? (
        <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-primary">
          {eyebrow}
        </p>
      ) : null}
      <h2 className={`text-2xl font-bold sm:text-3xl ${titleSize==="lg"? "text-3xl font-bold leading-tight sm:text-6xl mb-3 sm:mb-4":""}`}>{title}</h2>
      {subtitle ? (
        <p
          className={`mt-2 text-muted-foreground ${align === "center" ? "mx-auto max-w-2xl" : ""
            }`}
        >
          {subtitle}
        </p>
      ) : null}
       {description ? (
        <p
          className={`mt-2 text-base leading-7 sm:text-lg ${align === "center" ? "mx-auto max-w-2xl" : ""
            }`}
        >
          {description}
        </p>
      ) : null}
    </div>
  );
}

function toOfferSlide(offer: OfferCardDTO, country?: string): OfferSlide {
  return {
    title: offer.title,
    description: offer.description,
    image: offer.images[0] || destinationImage(offer.title),
    href: hrefWithCountry(normalizePackageHref(offer.href), country),
    price: offer.priceLabel || undefined,
    ctaLabel: offer.ctaLabel || "View packages",
  };
}
