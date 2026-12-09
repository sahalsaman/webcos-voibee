import Link from "next/link";
import { ActivityIcon, FlightIcon, HolidayIcon, HotelIcon } from "@/components/site/nav-icons";

/* Quick links above the home hero. Mobile only: on medium and large screens the navbar shows the same links. */
const TILES = [
  { href: "/packages", label: "Holidays", Icon: HolidayIcon },
  { href: "/flights", label: "Flights", Icon: FlightIcon },
  { href: "/hotels", label: "Hotels", Icon: HotelIcon },
  { href: "/activities", label: "Activities", Icon: ActivityIcon },
];

export function ServiceTiles({ country }: { country?: string }) {
  const withCountry = (href: string) => (country ? `${href}?c=${encodeURIComponent(country)}` : href);
  return (
    <nav aria-label="Book" className="px-4 pb-1 pt-4 sm:px-6 md:hidden">
      <ul className="mx-auto grid max-w-3xl grid-cols-4 gap-2.5 sm:gap-4">
        {TILES.map(({ href, label, Icon }) => (
          <li key={href}>
            <Link
              href={withCountry(href)}
              className="group flex h-full flex-col items-center gap-1.5 rounded-2xl py-1 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex size-15 items-center justify-center rounded-2xl bg-secondary/45 ring-1 ring-secondary transition group-hover:-translate-y-0.5 group-hover:shadow-md group-active:scale-95 sm:size-18">
                <Icon className="size-10 sm:size-12" />
              </span>
              <span className="text-xs font-semibold leading-tight text-slate-800 sm:text-sm">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
