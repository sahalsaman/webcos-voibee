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
    <nav aria-label="Book" className="bg-secondary/40 px-3 py-3 sm:px-6 sm:py-4 md:hidden">
      <ul className="mx-auto grid max-w-3xl grid-cols-4 gap-2 sm:gap-4">
        {TILES.map(({ href, label, Icon }) => (
          <li key={href}>
            <Link
              href={withCountry(href)}
              className="flex h-full flex-col items-center justify-center gap-1.5 rounded-2xl bg-white px-1 py-3 text-center shadow-sm ring-1 ring-border/60 transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-2 sm:py-4"
            >
              <Icon />
              <span className="text-[13px] font-bold leading-tight text-primary sm:text-base">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
