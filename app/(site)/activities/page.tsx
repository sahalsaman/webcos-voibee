import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Search, Sparkles } from "lucide-react";
import { ActivityCard } from "@/components/activity/activity-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SwipeRow } from "@/components/home/swipe-row";
import { getActivities, getActivityTypes } from "@/lib/data";

export const metadata: Metadata = { title: "Activities & Experiences", description: "Book memorable activities and experiences with Voibee." };
type SP = Record<string, string | string[] | undefined>;
const str = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

export default async function ActivitiesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams; const q = str(sp.q) ?? ""; const type = str(sp.type) ?? "";
  const [types, activities, seasonal, bestSelling] = await Promise.all([getActivityTypes(), getActivities({ q, type }), getActivities({ seasonal: true, limit: 8 }), getActivities({ bestSelling: true, limit: 12 })]);
  return <main className="bg-white">
    <div className="mx-auto max-w-7xl overflow-x-clip px-4 pb-6 pt-4 sm:px-6 sm:py-8 sm:pt-6 lg:px-8" >

    <section className="pb-4 sm:py-14">
      <div className="relative min-h-[430px] overflow-hidden rounded-3xl bg-slate-950 shadow-xl sm:min-h-[560px] sm:rounded-[28px] sm:shadow-2xl">
        <Image src="https://images.unsplash.com/photo-1533104816931-20fa691ff6ca?auto=format&fit=crop&w=2000&q=85" alt="Activities around the world" fill priority className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/88 via-slate-950/50 to-slate-950/10" />
        <div className="relative flex min-h-[430px] items-start px-5 pb-40 pt-8 sm:min-h-[560px] sm:items-center sm:px-12 sm:pb-32 sm:pt-0 lg:px-16"><div className="max-w-2xl text-white"><p className="text-xs font-bold uppercase tracking-[0.2em] text-secondary sm:text-sm sm:tracking-[0.22em]">Things to do with Voibee</p><h1 className="mt-3 text-3xl font-semibold leading-tight sm:mt-4 sm:text-6xl">Find experiences worth traveling for.</h1><p className="mt-3 max-w-xl text-base leading-7 text-white/85 sm:mt-5 sm:text-lg sm:leading-8">Discover iconic attractions, outdoor adventures, family fun and unforgettable local experiences.</p></div></div>
        <form className="absolute inset-x-4 bottom-4 mx-auto flex max-w-4xl flex-col gap-2 rounded-2xl bg-white p-2.5 shadow-2xl sm:inset-x-5 sm:bottom-8 sm:flex-row sm:p-3" action="/activities"><label className="flex min-w-0 flex-1 items-center gap-3 rounded-xl bg-slate-50 px-4"><Search className="size-5 text-primary" /><span className="sr-only">Search activities</span><input name="q" defaultValue={q} placeholder="Search activity or destination" className="h-12 w-full bg-transparent text-base font-medium text-slate-900 outline-none placeholder:text-slate-400 sm:h-14" /></label><Button type="submit" size="lg" className="h-12 w-full rounded-xl px-6 sm:h-14 sm:w-auto">Search activities</Button></form>
      </div>
    </section>

    <section className="py-6 sm:py-14"><Heading title="Explore activity types" subtitle="Choose an experience style and start discovering." />{types.length ? <div className="mt-4 sm:mt-7"><SwipeRow label="Activity types" className="sm:mx-0 sm:grid sm:snap-none sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-5" itemClassName="w-[42%] sm:w-auto" dotsClassName="hidden">{types.map((item) => <Link key={item._id} href={`/activities?type=${item.slug}`} className="group relative block aspect-[4/5] overflow-hidden rounded-2xl bg-secondary"><Image src={item.image || "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=800&q=80"} alt={item.name} fill className="object-cover transition duration-500 group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" /><div className="absolute inset-x-0 bottom-0 p-3 text-white sm:p-4"><h3 className="text-base font-extrabold leading-tight sm:text-lg">{item.name}</h3><p className="mt-1 line-clamp-2 hidden text-xs text-white/75 sm:block">{item.description}</p></div></Link>)}</SwipeRow></div> : <EmptyState icon={Sparkles} title="Activity types are coming soon" />}</section>

    {(q || type) ? <section className="py-6 sm:py-10"><Heading title="Search results" subtitle={`${activities.length} matching experiences`} action={<Button asChild variant="outline"><Link href="/activities">Clear search</Link></Button>} />{activities.length ? <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-5 sm:mt-7 sm:gap-6 lg:grid-cols-4">{activities.map((activity) => <ActivityCard key={activity._id} activity={activity} />)}</div> : <div className="mt-6"><EmptyState icon={Search} title="No matching activities" description="Try another activity name or destination." /></div>}</section> : null}

    <section className="-mx-4 bg-slate-50 px-4 sm:mx-0 sm:px-0"><div className="py-6 sm:py-14"><Heading title="Explore This Season’s Best Activities" subtitle="Handpicked seasonal activities, trending experiences and unforgettable adventures." />{seasonal.length ? <div className="mt-4 sm:mt-7"><SwipeRow label="Seasonal activities" className="sm:mx-0 sm:grid sm:snap-none sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4" itemClassName="w-[68%] sm:w-auto">{seasonal.map((activity) => <ActivityCard key={activity._id} activity={activity} />)}</SwipeRow></div> : <EmptyState icon={Sparkles} title="Seasonal experiences are coming soon" />}</div></section>

    <section className="py-6 sm:py-14"><Heading title="Best-Selling Experiences Worldwide" subtitle="Traveler favorites across the world’s most exciting destinations." action={<Button asChild variant="outline"><Link href="/activities?q=experience">View all <ArrowRight className="size-4" /></Link></Button>} />{bestSelling.length ? <div className="mt-4 sm:mt-7"><SwipeRow label="Best-selling experiences" className="sm:mx-0 sm:grid sm:snap-none sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4" itemClassName="w-[68%] sm:w-auto">{bestSelling.map((activity) => <ActivityCard key={activity._id} activity={activity} />)}</SwipeRow></div> : <EmptyState icon={Sparkles} title="Best-selling experiences are coming soon" />}</section>
  </div>
  </main >;
}

function Heading({ title, subtitle, action }: { title: string; subtitle: string; action?: React.ReactNode }) { return <div className="flex items-end justify-between gap-3 sm:flex-wrap sm:gap-4"><div className="min-w-0"><h2 className="text-xl font-extrabold leading-tight tracking-tight text-slate-950 sm:text-3xl">{title}</h2><p className="mt-1 text-sm text-muted-foreground sm:mt-2 sm:text-base">{subtitle}</p></div>{action ? <div className="shrink-0 [&_a]:h-9 [&_a]:px-3 sm:[&_a]:h-10 sm:[&_a]:px-4">{action}</div> : null}</div>; }
