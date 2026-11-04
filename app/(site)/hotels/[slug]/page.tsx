import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BadgeCheck, MapPin, ShieldCheck } from "lucide-react";
import { HotelBookingForm } from "@/components/hotel/hotel-booking-form";
import { getDirectBookingHotels } from "@/lib/data";
import { destinationImage } from "@/lib/images";

export default async function HotelDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const hotel = (await getDirectBookingHotels()).find((item) => item._id === slug);
  if (!hotel) notFound();
  const supplier = typeof hotel.supplier === "object" && hotel.supplier ? hotel.supplier : null;
  const location = [supplier?.city, supplier?.country].filter(Boolean).join(", ");
  return <main className="min-h-screen bg-slate-50/60 px-4 py-8 sm:px-6 sm:py-12"><div className="mx-auto max-w-6xl"><Link href="/hotels" className="inline-flex items-center gap-2 text-sm font-bold text-primary hover:underline"><ArrowLeft className="size-4" />All hotels</Link><div className="mt-5 grid gap-7 lg:grid-cols-[1fr_390px]"><section className="overflow-hidden rounded-3xl border bg-white shadow-sm"><div className="relative aspect-[16/8] bg-secondary"><Image src={hotel.image || destinationImage(supplier?.city || "India")} alt={hotel.name} fill priority sizes="(max-width: 1024px) 100vw, 60vw" className="object-cover" /><span className="absolute left-5 top-5 inline-flex items-center gap-2 rounded-full bg-white/95 px-3 py-2 text-xs font-extrabold text-primary shadow"><BadgeCheck className="size-4" />SafeStay verified</span></div><div className="p-6 sm:p-8"><p className="text-xs font-bold uppercase tracking-wider text-primary">Voibee Hotels</p><h1 className="mt-2 text-3xl font-extrabold text-slate-950 sm:text-4xl">{hotel.name}</h1>{location ? <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-muted-foreground"><MapPin className="size-4 text-primary" />{location}</p> : null}{hotel.description ? <p className="mt-6 leading-7 text-muted-foreground">{hotel.description}</p> : null}{hotel.facilities?.length ? <div className="mt-7"><h2 className="font-bold text-slate-950">Facilities</h2><div className="mt-3 flex flex-wrap gap-2">{hotel.facilities.map((facility) => <span key={facility} className="rounded-full bg-secondary px-3 py-1.5 text-sm font-medium">{facility}</span>)}</div></div> : null}<div className="mt-8 rounded-2xl bg-secondary/50 p-5 text-sm"><ShieldCheck className="mb-2 size-5 text-primary" /><b className="block text-slate-950">Booking with confidence</b><p className="mt-1 leading-6 text-muted-foreground">Your room request is checked against live hotel inventory. Voibee confirms availability before requesting payment.</p></div></div></section><aside><HotelBookingForm hotel={hotel} /></aside></div></div></main>;
}
