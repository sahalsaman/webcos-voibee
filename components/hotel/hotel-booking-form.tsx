"use client";

import { useEffect, useMemo, useState } from "react";
import { useTravelerContact, splitPhone } from "@/lib/use-traveler-contact";
import { CheckCircle2, Loader2, Minus, Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { portalFetch } from "@/lib/portal-api-client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { roomOccupancy } from "@/lib/hotel-occupancy";

type Room = { _id: string; category: string; capacity: number; numberOfRooms: number; price: number; amenities?: string[]; freeChildren?: number; seasonalPrices?: Array<{ childPrice?: number; extraBedPrice?: number }> };
type Hotel = { _id: string; name: string; rooms?: Room[]; additionalTax?: boolean; taxLabel?: string; taxPercentage?: number };
declare global { interface Window { Razorpay?: new (options: Record<string, unknown>) => { open: () => void }; } }

function dateKey(date: Date) { return date.toISOString().slice(0, 10); }
function money(value: number) { return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value); }

export function HotelBookingForm({ hotel }: { hotel: Hotel }) {
  // A room without a nightly price cannot be booked or paid for.
  const rooms = (hotel.rooms ?? []).filter((room) => Number(room.price) > 0);
  const today = dateKey(new Date());
  const tomorrow = dateKey(new Date(Date.now() + 86_400_000));
  const [roomId, setRoomId] = useState(rooms[0]?._id ?? "");
  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState(tomorrow);
  const [roomCount, setRoomCount] = useState(1);
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [infants, setInfants] = useState(0);
  const [form, setForm] = useState({ name: "", email: "", phone: "", notes: "" });
  const [countryCode, setCountryCode] = useState("+91");
  // Signed-in travellers: prefill the guest details from their account when still empty.
  useTravelerContact((account) => { const phone = splitPhone(account.phone); setForm((current) => ({ ...current, name: current.name || account.name, email: current.email || account.email, phone: current.phone || phone.number })); if (phone.number) setCountryCode((current) => (current === "+91" ? phone.code : current)); });
  const [countries, setCountries] = useState<{ phoneCode: string; name: string; flag: string }[]>([]);
  const [paymentMode, setPaymentMode] = useState<"online" | "offline">("offline");
  const [loading, setLoading] = useState(false);
  const [confirmation, setConfirmation] = useState<{ trackingNumber: string; amount: number; status?: string } | null>(null);
  const room = rooms.find((item) => item._id === roomId);
  const nights = useMemo(() => Math.max(1, Math.ceil((new Date(`${checkOut}T00:00:00`).getTime() - new Date(`${checkIn}T00:00:00`).getTime()) / 86_400_000)), [checkIn, checkOut]);
  // Today's season (the portal marks it as activeSeason), else the Default season.
  const rates = (room?.seasonalPrices as Array<{ name?: string; childPrice?: number; extraBedPrice?: number }> | undefined)?.find((season) => season.name === (room as { activeSeason?: string }).activeSeason) ?? room?.seasonalPrices?.[0] ?? {};
  const includedGuests = Math.min(room?.capacity ?? 1, Math.max(1, Number((room as { sleeps?: number | null } | undefined)?.sleeps) || (room?.capacity ?? 1)));
  const extraAdultRate = Number((rates as { extraAdultPrice?: number }).extraAdultPrice) || 0;
  // Children allowed per room (empty = same as the adult maximum).
  const maxChildrenPerRoom = Math.min(room?.capacity ?? 1, (room as { maxChildren?: number | null } | undefined)?.maxChildren ?? (room?.capacity ?? 1));
  const freeChildrenPerRoom = Math.min(maxChildrenPerRoom, room?.freeChildren ?? 0);
  const extraChildRate = Number(rates.childPrice) || 0;
  const occupancy = roomOccupancy({ rooms: roomCount, capacity: room?.capacity ?? 1, included: includedGuests, extraAdultPrice: extraAdultRate, maxChildren: maxChildrenPerRoom, freeChildren: room?.freeChildren, childPrice: rates.childPrice, extraBedPrice: rates.extraBedPrice, adults, children });
  const extraLines = occupancy.lines.map((line) => ({ ...line, amount: line.unitPrice * line.quantity * nights }));
  const subtotal = (room?.price ?? 0) * roomCount * nights + extraLines.reduce((sum, line) => sum + line.amount, 0);
  const guests = adults + children;
  // Most adults per room is the room's capacity; children have their own maximum.
  const maxPerRoom = room?.capacity ?? 1;
  const tax = hotel.additionalTax ? subtotal * Number(hotel.taxPercentage || 0) / 100 : 0;
  const total = subtotal + tax;
  useEffect(() => { portalFetch("/api/countries/phone-codes").then((r) => r.json()).then((r) => setCountries(r.data ?? [])).catch(() => undefined); }, []);

  function update(key: keyof typeof form, value: string) { setForm((current) => ({ ...current, [key]: value })); }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!room) return toast.error("Choose a room category");
    if (checkOut <= checkIn) return toast.error("Check-out must be after check-in");
    if (occupancy.error) return toast.error(occupancy.error);
    setLoading(true);
    try {
      const response = await fetch("/api/hotel-bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hotelId: hotel._id, roomId, checkIn, checkOut, rooms: roomCount, guests, adults, children, infants, paymentMode, travelerDetails: { ...form, phone: `${countryCode}${form.phone.replace(/\D/g, "")}` } }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Could not submit your stay request");
      if (paymentMode === "online" && result.data.orderId && result.data.keyId) {
        if (!window.Razorpay) { const script = document.createElement("script"); script.src = "https://checkout.razorpay.com/v1/checkout.js"; await new Promise((resolve, reject) => { script.onload = resolve; script.onerror = reject; document.body.appendChild(script); }); }
        const Checkout = window.Razorpay; if (!Checkout) throw new Error("Payment checkout unavailable");
        new Checkout({ key: result.data.keyId, amount: Math.round(result.data.amount * 100), currency: "INR", name: hotel.name, order_id: result.data.orderId, handler: async (payment: Record<string, string>) => { const verify = await fetch("/api/hotel-bookings/payment/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payment, trackingNumber: result.data.trackingNumber, confirmationToken: result.data.confirmationToken }) }); const verified = await verify.json(); if (!verify.ok || !verified.success) return toast.error(verified.message || "Payment verification failed"); setConfirmation(verified.data); toast.success("Hotel booking confirmed"); } }).open();
      } else { setConfirmation(result.data); toast.success("Stay request submitted"); }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not submit your stay request");
    } finally { setLoading(false); }
  }

  if (!rooms.length) return <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">Online room selection is not available for this property yet. Please contact Voibee support.</div>;
  if (confirmation) { const paid = confirmation.status === "confirmed"; return <section className="rounded-3xl border border-emerald-200 bg-emerald-50 p-6 text-center"><CheckCircle2 className="mx-auto size-11 text-emerald-600" /><h2 className="mt-3 text-xl font-extrabold text-slate-950">{paid ? "Your stay is booked" : "Stay request received"}</h2><p className="mt-2 text-sm text-slate-700">Your reference is <b>{confirmation.trackingNumber}</b>. {paid ? "Payment received. The booking confirmation is on its way to your email and WhatsApp." : "The Voibee team will confirm availability and payment details shortly."}</p><p className="mt-3 font-bold text-primary">{paid ? `Paid: ${money(confirmation.amount)}` : `Estimated stay total: ${money(confirmation.amount)}`}</p></section>; }

  return <form onSubmit={submit} className="space-y-5 rounded-3xl border border-primary/15 bg-white p-5 shadow-lg shadow-primary/5 sm:p-6">
    <div><p className="text-xs font-bold uppercase tracking-wider text-primary">Book your stay</p><h2 className="mt-1 text-xl font-extrabold text-slate-950">Choose room and dates</h2></div>
    <div><Label className="mb-1.5 block">Room category <span className="text-destructive">*</span></Label><Select value={roomId} onChange={(event) => { setRoomId(event.target.value); setAdults(1); setChildren(0); setRoomCount(1); }}>{rooms.map((item) => <option key={item._id} value={item._id}>{item.category} · {money(item.price)} / night</option>)}</Select>{room ? <p className="mt-2 text-xs text-muted-foreground">{`Up to ${room.capacity} guest${room.capacity === 1 ? "" : "s"} per room (adults + children${maxChildrenPerRoom < (room.capacity ?? 1) ? `, at most ${maxChildrenPerRoom} child${maxChildrenPerRoom === 1 ? "" : "ren"}` : ""}) · rate covers ${includedGuests} adult${includedGuests === 1 ? "" : "s"}${freeChildrenPerRoom ? ` + ${freeChildrenPerRoom} child${freeChildrenPerRoom === 1 ? "" : "ren"}` : ""}`} · {room.numberOfRooms} room{room.numberOfRooms === 1 ? "" : "s"} available</p> : null}{room && (extraAdultRate || extraChildRate) ? <div className="mt-2 grid grid-cols-2 gap-2 text-xs">{extraAdultRate ? <div className="rounded-lg bg-secondary/60 px-3 py-2"><span className="block text-muted-foreground">Extra adult</span><b>{money(extraAdultRate)} / night</b></div> : null}{extraChildRate && maxChildrenPerRoom ? <div className="rounded-lg bg-secondary/60 px-3 py-2"><span className="block text-muted-foreground">Extra child (2–11)</span><b>{money(extraChildRate)} / night</b></div> : null}</div> : null}</div>
    <div className="grid grid-cols-2 gap-3"><div><Label className="mb-1.5 block">Check-in</Label><Input required min={today} type="date" value={checkIn} onChange={(event) => { setCheckIn(event.target.value); if (checkOut <= event.target.value) setCheckOut(event.target.value); }} /></div><div><Label className="mb-1.5 block">Check-out</Label><Input required min={checkIn} type="date" value={checkOut} onChange={(event) => setCheckOut(event.target.value)} /></div></div>
    <div className="grid grid-cols-2 gap-3"><Stepper label="Rooms" value={roomCount} min={1} max={room?.numberOfRooms ?? 1} onChange={setRoomCount} /><Stepper label="Adults" value={adults} min={1} max={Math.max(1, maxPerRoom * roomCount - children)} onChange={setAdults} /></div>
    <div className="grid grid-cols-2 gap-3"><Stepper label="Children (2–11)" value={children} min={0} max={Math.max(0, Math.min(maxChildrenPerRoom * roomCount, maxPerRoom * roomCount - adults))} onChange={setChildren} /><Stepper label="Infants (under 2)" value={infants} min={0} max={2 * roomCount} onChange={setInfants} /></div>
    {room ? <p className="-mt-2 text-xs text-muted-foreground">Infants stay free.{room.freeChildren ? ` ${room.freeChildren} child${room.freeChildren === 1 ? "" : "ren"} per room included in the rate.` : ""}{Number(rates.childPrice) > 0 ? ` ${room.freeChildren ? "Other children" : "Children"} ${money(Number(rates.childPrice))} / night.` : ""}</p> : null}
    <div className="border-t pt-5"><p className="text-xs font-bold uppercase tracking-wider text-primary">Guest details</p><div className="mt-3 grid gap-3"><div><Label className="mb-1.5 block">Full name <span className="text-destructive">*</span></Label><Input required value={form.name} onChange={(event) => update("name", event.target.value)} /></div><div><Label className="mb-1.5 block">Email <span className="text-destructive">*</span></Label><Input required type="email" value={form.email} onChange={(event) => update("email", event.target.value)} /></div><div><Label className="mb-1.5 block">Mobile number <span className="text-destructive">*</span></Label><div className="flex h-10 rounded-md border bg-background focus-within:ring-2 focus-within:ring-primary"><select aria-label="Country calling code" className="max-w-28 rounded-l-md border-r bg-transparent px-2 text-sm font-semibold outline-none" value={countryCode} onChange={(event) => setCountryCode(event.target.value)}>{(countries.length ? countries : [{ phoneCode: "+91", name: "India", flag: "🇮🇳" }]).map((country) => <option key={`${country.phoneCode}-${country.name}`} value={country.phoneCode}>{country.flag} {country.phoneCode}</option>)}</select><Input required inputMode="numeric" maxLength={15} placeholder="Mobile number" value={form.phone} onChange={(event) => update("phone", event.target.value.replace(/\D/g, "").slice(0, 15))} className="h-full border-0 shadow-none focus-visible:ring-0" /></div></div><div><Label className="mb-1.5 block">Special requests <span className="text-muted-foreground">(optional)</span></Label><Input value={form.notes} onChange={(event) => update("notes", event.target.value)} /></div></div></div>
    <div className="rounded-2xl bg-secondary/60 p-4 text-sm"><div className="flex justify-between"><span>{money(room?.price ?? 0)} × {roomCount} room × {nights} night{nights === 1 ? "" : "s"}</span><b>{money((room?.price ?? 0) * roomCount * nights)}</b></div>{extraLines.map((line) => <div key={line.label} className="mt-2 flex justify-between"><span>{line.label.replace(" (per night)", "")}: {money(line.unitPrice)} × {line.quantity} × {nights} night{nights === 1 ? "" : "s"}</span><b>{money(line.amount)}</b></div>)}{occupancy.error ? <p className="mt-2 text-xs font-medium text-destructive">{occupancy.error}</p> : null}{tax ? <div className="mt-2 flex justify-between text-muted-foreground"><span>{hotel.taxLabel || "Tax"} ({hotel.taxPercentage}%)</span><span>{money(tax)}</span></div> : null}<div className="mt-3 flex justify-between border-t border-border pt-3 text-base"><b>Estimated total</b><b className="text-primary">{money(total)}</b></div></div>
    <div><Label className="mb-1.5 block">Payment method <span className="text-destructive">*</span></Label><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={paymentMode} onChange={(event) => setPaymentMode(event.target.value as "online" | "offline")}><option value="offline">Pay offline / request confirmation</option><option value="online">Pay online securely</option></select></div><Button className="w-full" size="lg" disabled={loading}>{loading ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}{paymentMode === "online" ? `Pay ${money(total)} & book` : "Request booking"}</Button><p className="text-center text-xs leading-5 text-muted-foreground">{paymentMode === "online" ? "You pay securely with Razorpay. The room is confirmed as soon as the payment succeeds." : "Availability is confirmed by Voibee before payment. No payment is taken now."}</p>
  </form>;
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  return <div><Label className="mb-1.5 block">{label}</Label><div className="flex h-10 items-center justify-between rounded-md border px-1"><button className="grid size-8 place-items-center rounded hover:bg-secondary disabled:opacity-40" type="button" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Remove ${label}`}><Minus className="size-4" /></button><span className="font-semibold">{value}</span><button className="grid size-8 place-items-center rounded hover:bg-secondary disabled:opacity-40" type="button" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`Add ${label}`}><Plus className="size-4" /></button></div></div>;
}
