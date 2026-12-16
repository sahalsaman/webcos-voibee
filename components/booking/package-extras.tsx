"use client";

import Image from "next/image";
import { BedDouble, Check, Minus, PackagePlus, Plus } from "lucide-react";
import { activityCharge, optionImage, optionLabel, roomChoices, stayDays, tripDate, type AddonActivity, type ActivityRecord, type PackageStayDay, type StayPax, type stayPricing } from "@/lib/package-pricing";
import { useCurrency } from "@/components/currency/currency-provider";
import { basisQuantity, basisUnit, type PaxCount } from "@/lib/price-basis";
import { cn } from "@/lib/utils";
import type { ItineraryHotel, ItineraryItem, PackageAddon } from "@/types";

export type HotelDay = { day: number; title: string; options: ItineraryHotel[]; defaultIndex: number };
type Asset = { name?: string; image?: string; description?: string };

const asset = (hotel: ItineraryHotel): Asset => (hotel.hotel_id && typeof hotel.hotel_id === "object" ? hotel.hotel_id as Asset : {});
export const hotelLabel = (hotel: ItineraryHotel) => hotel.name || asset(hotel).name || "Hotel";

/** Itinerary days with more than one hotel option (the traveller can choose). */
export function hotelDays(itinerary: ItineraryItem[] = []): HotelDay[] {
  return itinerary.flatMap((day, position) => {
    const options = day.hotels ?? [];
    if (options.length < 2) return [];
    return [{ day: Number(day.day) || position + 1, title: day.title || "", options, defaultIndex: Math.max(0, options.findIndex((option) => option.isDefault)) }];
  });
}

/** Same rule as the portal (lib/package-extras): the default hotel is included; others cost extraPrice × units. */
export function extrasTotal(days: HotelDay[], choices: Record<number, number>, addons: PackageAddon[], chosenAddons: string[], pax: PaxCount) {
  const hotels = days.map((day) => {
    const index = choices[day.day] ?? day.defaultIndex;
    const option = day.options[index] ?? day.options[day.defaultIndex];
    const isDefault = index === day.defaultIndex;
    const unitPrice = isDefault ? 0 : Number(option.extraPrice || 0);
    const quantity = basisQuantity(option.priceBasis, pax);
    return { day: day.day, dayTitle: day.title, option: index, name: hotelLabel(option), isDefault, unitPrice, priceBasis: option.priceBasis || "person", quantity, amount: unitPrice * quantity };
  });
  const picked = addons.filter((addon) => chosenAddons.includes(addon._id)).map((addon) => {
    const quantity = basisQuantity(addon.priceBasis, pax);
    return { id: addon._id, name: addon.name, unitPrice: Number(addon.price || 0), priceBasis: addon.priceBasis || "person", quantity, amount: Number(addon.price || 0) * quantity };
  });
  return { hotels, addons: picked, amount: [...hotels, ...picked].reduce((sum, item) => sum + item.amount, 0) };
}

/** Choose a hotel for each day that offers options. */
export function HotelChoices({ days, choices, onChoose, pax }: { days: HotelDay[]; choices: Record<number, number>; onChoose: (day: number, option: number) => void; pax: PaxCount }) {
  const { formatCurrency } = useCurrency();
  return (
    <div className="space-y-5">
      {days.map((day) => (
        <div key={day.day}>
          <p className="mb-2 text-sm font-semibold">Day {day.day}{day.title ? ` · ${day.title}` : ""}</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {day.options.map((option, index) => {
              const chosen = (choices[day.day] ?? day.defaultIndex) === index;
              const isDefault = index === day.defaultIndex;
              const extra = isDefault ? 0 : Number(option.extraPrice || 0);
              const image = option.image || asset(option).image;
              return (
                <button key={index} type="button" onClick={() => onChoose(day.day, index)} className={cn("relative flex gap-3 rounded-2xl border-2 p-2.5 text-left transition", chosen ? "border-primary bg-primary/5" : "border-slate-200 hover:border-primary/40")}>
                  <span className="relative size-16 shrink-0 overflow-hidden rounded-xl bg-secondary">{image ? <Image src={image} alt={hotelLabel(option)} fill unoptimized sizes="64px" className="object-cover" /> : <BedDouble className="m-auto mt-5 size-6 text-muted-foreground" />}</span>
                  <span className="min-w-0 flex-1">
                    <b className="line-clamp-2 text-sm">{hotelLabel(option)}</b>
                    <span className={cn("mt-1 block text-xs font-semibold", isDefault ? "text-emerald-700" : extra < 0 ? "text-emerald-700" : "text-slate-600")}>
                      {isDefault ? "Included" : extra === 0 ? "No extra cost" : `${extra > 0 ? "+" : "−"}${formatCurrency(Math.abs(extra))} / ${basisUnit(option.priceBasis)}`}
                    </span>
                    {!isDefault && extra ? <span className="block text-[11px] text-muted-foreground">{extra > 0 ? "+" : "−"}{formatCurrency(Math.abs(extra) * basisQuantity(option.priceBasis, pax))} for your group</span> : null}
                  </span>
                  {chosen ? <span className="absolute right-2 top-2 grid size-5 place-items-center rounded-full bg-primary text-white"><Check className="size-3.5" /></span> : null}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Optional add-ons with image, description and price. */
export function AddonChoices({ addons, chosen, onToggle, pax }: { addons: PackageAddon[]; chosen: string[]; onToggle: (id: string) => void; pax: PaxCount }) {
  const { formatCurrency } = useCurrency();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {addons.map((addon) => {
        const selected = chosen.includes(addon._id);
        const quantity = basisQuantity(addon.priceBasis, pax);
        return (
          <button key={addon._id} type="button" onClick={() => onToggle(addon._id)} className={cn("relative flex gap-3 rounded-2xl border-2 p-3 text-left transition", selected ? "border-primary bg-primary/5" : "border-slate-200 hover:border-primary/40")}>
            <span className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-secondary">{addon.image ? <Image src={addon.image} alt={addon.name} fill unoptimized sizes="80px" className="object-cover" /> : <PackagePlus className="m-auto mt-7 size-6 text-muted-foreground" />}</span>
            <span className="min-w-0 flex-1 pr-6">
              <b className="block">{addon.name}</b>
              {addon.description ? <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">{addon.description}</span> : null}
              <span className="mt-1.5 block text-sm font-bold text-primary">{formatCurrency(addon.price)} <span className="text-xs font-medium text-muted-foreground">/ {basisUnit(addon.priceBasis)}</span></span>
              {quantity > 1 ? <span className="block text-[11px] text-muted-foreground">{formatCurrency(addon.price * quantity)} for your group ({quantity} {basisUnit(addon.priceBasis)}s)</span> : null}
            </span>
            <span className={cn("absolute right-3 top-3 grid size-5 place-items-center rounded-md border-2", selected ? "border-primary bg-primary text-white" : "border-slate-300 bg-white")}>{selected ? <Check className="size-3.5" /> : null}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Per-room packages: number of rooms for the trip, and the hotel + room category
 * of every night (lib/package-hotels.ts). Prices are per room per night.
 */
export function StayChoices({ startDate, itinerary, hotelPicks, roomPicks, rooms, minRooms, maxRooms, stay, onHotel, onRoom, onRooms }: {
  startDate: string; itinerary: ItineraryItem[] | PackageStayDay[]; hotelPicks: Record<number, number>; roomPicks: Record<number, string>; rooms: number; minRooms: number; maxRooms: number;
  stay: ReturnType<typeof stayPricing>; onHotel: (day: number, option: number) => void; onRoom: (day: number, roomId: string) => void; onRooms: (rooms: number) => void;
}) {
  const { formatCurrency } = useCurrency();
  const days = stayDays(itinerary as PackageStayDay[]);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary/50 p-4">
        <div><p className="font-semibold">Rooms</p><p className="text-xs text-muted-foreground">{minRooms === 1 ? "1 room fits your group" : `${minRooms} rooms needed for your group`}{maxRooms > minRooms ? ". Add rooms if some travellers want their own room." : "."}</p></div>
        <div className="flex items-center gap-2 rounded-xl border bg-white p-1">
          <button type="button" aria-label="Remove a room" disabled={rooms <= minRooms} onClick={() => onRooms(rooms - 1)} className="grid size-9 place-items-center rounded-lg hover:bg-muted disabled:opacity-40"><Minus className="size-4" /></button>
          <b className="w-6 text-center" aria-live="polite">{rooms}</b>
          <button type="button" aria-label="Add a room" disabled={rooms >= maxRooms} onClick={() => onRooms(rooms + 1)} className="grid size-9 place-items-center rounded-lg hover:bg-muted disabled:opacity-40"><Plus className="size-4" /></button>
        </div>
      </div>
      {days.map((day) => {
        const chosenIndex = hotelPicks[day.day] ?? day.defaultIndex;
        const option = day.options[chosenIndex] ?? day.options[day.defaultIndex];
        const date = tripDate(startDate, day.day);
        const choices = roomChoices(option, date);
        const night = stay.nights.find((item) => item.day === day.day);
        return (
          <div key={day.day} className="rounded-2xl border p-3">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2"><p className="text-sm font-semibold">Night {day.day} · {new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(new Date(`${date}T12:00:00`))}{day.title ? ` · ${day.title}` : ""}</p>{night ? <p className="text-sm font-bold">{formatCurrency(night.amount)}</p> : null}</div>
            {day.options.length > 1 ? (
              <div className="mb-3 grid gap-2 sm:grid-cols-2">
                {day.options.map((item, index) => {
                  const chosen = chosenIndex === index;
                  const rate = roomChoices(item, date)[0]?.rate ?? 0;
                  const image = optionImage(item);
                  return (
                    <button key={index} type="button" onClick={() => onHotel(day.day, index)} className={cn("relative flex gap-3 rounded-xl border-2 p-2 text-left transition", chosen ? "border-primary bg-primary/5" : "border-slate-200 hover:border-primary/40")}>
                      <span className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-secondary">{image ? <Image src={image} alt={optionLabel(item)} fill unoptimized sizes="48px" className="object-cover" /> : <BedDouble className="m-auto mt-3 size-5 text-muted-foreground" />}</span>
                      <span className="min-w-0 flex-1 pr-5"><b className="line-clamp-1 text-sm">{optionLabel(item)}</b><span className="block text-xs text-muted-foreground">from {formatCurrency(rate)} / room / night{index === day.defaultIndex ? " · included" : ""}</span></span>
                      {chosen ? <span className="absolute right-2 top-2 grid size-5 place-items-center rounded-full bg-primary text-white"><Check className="size-3.5" /></span> : null}
                    </button>
                  );
                })}
              </div>
            ) : <p className="mb-2 text-sm">{optionLabel(option)}</p>}
            {choices.length > 1 ? (
              <label className="block text-xs font-medium text-muted-foreground">Room category
                <select value={night?.roomId ?? roomPicks[day.day] ?? choices[0].id} onChange={(event) => onRoom(day.day, event.target.value)} className="mt-1 h-10 w-full rounded-lg border bg-white px-3 text-sm text-foreground">
                  {choices.map((choice, index) => <option key={choice.id} value={choice.id}>{choice.name} · {formatCurrency(choice.rate)} / room / night (max {choice.capacity} per room{choice.capacity > choice.included ? `, rate covers ${choice.included}` : ""}){index === 0 ? " · included" : ""}</option>)}
                </select>
              </label>
            ) : <p className="text-xs text-muted-foreground">{choices[0]?.name} · {formatCurrency(choices[0]?.rate ?? 0)} / room / night · max {choices[0]?.capacity} guests per room{choices[0] && choices[0].capacity > choices[0].included ? ` · rate covers ${choices[0].included}${choices[0].extraAdultRate ? ` (+${formatCurrency(choices[0].extraAdultRate)} per extra adult / night)` : ""}` : ""}{choices[0]?.childRate ? ` · child ${formatCurrency(choices[0].childRate)} / night` : ""}</p>}
            {night ? <p className="mt-2 text-xs text-muted-foreground">{formatCurrency(night.rate)} × {night.rooms} room{night.rooms === 1 ? "" : "s"}{night.extras.map((extra) => ` + ${extra.label.toLowerCase()} ${formatCurrency(extra.unitPrice)} × ${extra.quantity}`).join("")}</p> : null}
          </div>
        );
      })}
      {stay.error ? <p className="text-sm font-medium text-destructive">{stay.error}</p> : null}
    </div>
  );
}

const activityOf = (addon: AddonActivity) => addon.activity_id && typeof addon.activity_id === "object" ? addon.activity_id as ActivityRecord & { _id: string; destination?: string; duration?: string } : null;

/** Package add-on activities: season price for that trip day, for the whole group (child/infant rules of the activity). */
export function AddonActivityChoices({ addons, chosen, onToggle, pax, startDate }: { addons: AddonActivity[]; chosen: string[]; onToggle: (id: string) => void; pax: StayPax; startDate: string }) {
  const { formatCurrency } = useCurrency();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {addons.map((addon) => {
        const activity = activityOf(addon);
        if (!activity) return null;
        const id = String(activity._id);
        const day = Math.max(1, Number(addon.day) || 1);
        const charge = activityCharge(activity, tripDate(startDate, day), pax);
        const selected = chosen.includes(id);
        const image = activity.images?.[0];
        return (
          <button key={id} type="button" onClick={() => onToggle(id)} className={cn("relative flex gap-3 rounded-2xl border-2 p-3 text-left transition", selected ? "border-primary bg-primary/5" : "border-slate-200 hover:border-primary/40")}>
            <span className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-secondary">{image ? <Image src={image} alt={activity.title || "Activity"} fill unoptimized sizes="80px" className="object-cover" /> : <PackagePlus className="m-auto mt-7 size-6 text-muted-foreground" />}</span>
            <span className="min-w-0 flex-1 pr-6">
              <b className="block">{activity.title}</b>
              <span className="block text-xs text-muted-foreground">Day {day}{activity.duration ? ` · ${activity.duration}` : ""}</span>
              {activity.shortDescription ? <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">{activity.shortDescription}</span> : null}
              <span className="mt-1.5 block text-sm font-bold text-primary">{formatCurrency(charge.adultPrice)} <span className="text-xs font-medium text-muted-foreground">/ adult</span></span>
              <span className="block text-[11px] text-muted-foreground">{charge.amount ? `${formatCurrency(charge.amount)} for your group` : "Free for your group"}</span>
            </span>
            <span className={cn("absolute right-3 top-3 grid size-5 place-items-center rounded-md border-2", selected ? "border-primary bg-primary text-white" : "border-slate-300 bg-white")}>{selected ? <Check className="size-3.5" /> : null}</span>
          </button>
        );
      })}
    </div>
  );
}
