"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import type { TripCategory } from "@/lib/constants";
import { tripThemeLabel } from "@/lib/constants";
import { withCountryParam } from "@/lib/utils";

type Theme = {
  name: TripCategory;
  image: string;
  description: string;
};

export function ThemeCarousel({ themes, country }: { themes: Theme[]; country?: string }) {
  const carouselRef = useRef<HTMLDivElement>(null);

  function move(direction: -1 | 1) {
    const carousel = carouselRef.current;
    if (!carousel) return;

    const firstCard = carousel.firstElementChild as HTMLElement | null;
    const step = (firstCard?.offsetWidth ?? carousel.clientWidth) + 20;
    const atEnd = carousel.scrollLeft + carousel.clientWidth >= carousel.scrollWidth - step / 2;
    const atStart = carousel.scrollLeft <= step / 2;

    carousel.scrollTo({
      left: direction === 1 && atEnd ? 0 : direction === -1 && atStart ? carousel.scrollWidth : carousel.scrollLeft + direction * step,
      behavior: "smooth",
    });
  }

  useEffect(() => {
    if (window.matchMedia("(hover: none)").matches) return;
    const timer = window.setInterval(() => move(1), 3500);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="relative">
      <button type="button" onClick={() => move(-1)} aria-label="Previous trip themes" className="absolute left-1 top-1/2 z-10 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-lg transition hover:border-primary hover:text-primary sm:flex sm:-left-5">
        <ChevronLeft className="size-5" />
      </button>

      <div ref={carouselRef} className="-mx-4 grid snap-x snap-mandatory scroll-px-4 auto-cols-[40%] grid-flow-col grid-rows-1 gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:scroll-px-0 sm:px-1 scroll-smooth [scrollbar-width:none] sm:auto-cols-[calc(33.333%-0.834rem)] sm:grid-rows-1 sm:gap-5 lg:auto-cols-[calc(16.667%-1.042rem)] [&::-webkit-scrollbar]:hidden">
        {themes.map((theme) => (
          <Link key={theme.name} href={withCountryParam(`/packages?category=${encodeURIComponent(theme.name)}`, country)} className="group relative block snap-start pb-7 sm:pb-10">
            <div className="relative aspect-[4/5] overflow-hidden rounded-[22px] sm:rounded-[34px]">
              <Image src={theme.image} alt={`${tripThemeLabel(theme.name)} tour packages`} fill sizes="(max-width: 640px) 40vw, (max-width: 1024px) 38vw, 17vw" className="object-cover transition duration-500 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/30 via-transparent to-transparent" />
            </div>
            <div className="absolute inset-x-2 bottom-0 mx-auto flex min-h-16 max-w-[90%] flex-col items-center justify-center rounded-t-[999px] bg-white px-2 pb-2 pt-2 text-center shadow-[0_-8px_24px_rgba(15,23,42,0.08)] sm:min-h-28 sm:px-3 sm:pt-5">
            
              <h3 className=" text-sm font-extrabold tracking-tight text-slate-950 transition-colors group-hover:text-primary sm:text-base">{tripThemeLabel(theme.name)}</h3>
              <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-slate-500">Explore <ArrowRight className="size-3 transition-transform group-hover:translate-x-1" /></span>
            </div>
          </Link>
        ))}
      </div>

      <button type="button" onClick={() => move(1)} aria-label="Next trip themes" className="absolute right-1 top-1/2 z-10 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-lg transition hover:border-primary hover:text-primary sm:flex sm:-right-5">
        <ChevronRight className="size-5" />
      </button>
    </div>
  );
}
