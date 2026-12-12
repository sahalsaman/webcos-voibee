"use client";

import Image from "next/image";
import { BedDouble, Check, PackagePlus } from "lucide-react";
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
