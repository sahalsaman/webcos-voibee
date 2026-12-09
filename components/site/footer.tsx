"use client";

import Link from "next/link";
import { ChevronDown, Mail, MapPin, Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import { TRIP_CATEGORIES, tripThemeLabel } from "@/lib/constants";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { DestinationDTO } from "@/types";
import { appConfig } from "@/app/app,config";
import { useNativeMobileApp } from "@/lib/native-app";

export function Footer() {
  const params = useSearchParams();
  const country = params.get("c")?.toUpperCase();
  const [destinations, setDestinations] = useState<DestinationDTO[]>([]);
  const nativeApp = useNativeMobileApp();
  // Phones: one link group open at a time. From md up every group is always shown.
  const [openSection, setOpenSection] = useState<string | null>(null);
  const toggle = (key: string) => setOpenSection((current) => (current === key ? null : key));

  useEffect(() => {
    const controller = new AbortController();
    const qs = country ? `?c=${encodeURIComponent(country)}` : "";

    fetch(`/api/destinations${qs}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (payload?.success && Array.isArray(payload.data)) {
          setDestinations(payload.data.slice(0, 8));
        }
      })
      .catch((err) => {
        if (err.name !== "AbortError") setDestinations([]);
      });

    return () => controller.abort();
  }, [country]);
  const withCountry = (href: string) =>
    country ? `${href}${href.includes("?") ? "&" : "?"}c=${encodeURIComponent(country)}` : href;

  if (nativeApp) return null;

  return (
    <footer className="border-t border-border bg-card pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-0">
      <div className="mx-auto grid max-w-7xl gap-0 px-4 py-6 sm:px-6 md:grid-cols-4 md:gap-10 md:py-12 lg:px-8">
        <div className="pb-4 md:col-span-1 md:pb-0">

          <div className="space-y-2.5 text-sm text-muted-foreground md:mt-4 md:space-y-2">
            <a href={`tel:${appConfig.mobile.replace(/\s/g, "")}`} className="flex items-center gap-2 hover:text-primary"><Phone className="size-4 shrink-0 text-primary" />{appConfig.mobile}</a>
            <a href={`mailto:${appConfig.email}`} className="flex items-center gap-2 hover:text-primary"><Mail className="size-4 shrink-0 text-primary" />{appConfig.email}</a>
            <span className="flex items-start gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-primary" />{appConfig.address}</span>
          </div>
        </div>

        <FooterGroup title="Package themes" open={openSection === "themes"} onToggle={() => toggle("themes")}>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li><Link className="hover:text-foreground" href={withCountry("/packages")}>All packages</Link></li>
            {TRIP_CATEGORIES.slice(0, 4).map((theme) => (
              <li key={theme.label}>
                <Link className="hover:text-foreground" href={withCountry(`/packages?category=${encodeURIComponent(theme.label)}`)}>
                  {tripThemeLabel(theme.label)}
                </Link>
              </li>
            ))}
          </ul>
        </FooterGroup>

        <FooterGroup title="Destinations" open={openSection === "destinations"} onToggle={() => toggle("destinations")}>
          <ul className="grid grid-cols-2 gap-2 text-sm text-muted-foreground">
            <li className="col-span-2"><Link className="font-medium text-primary hover:underline" href={withCountry("/destinations")}>View all destinations</Link></li>
            {destinations.map((d) => (
              <li key={d._id}>
                <Link className="hover:text-foreground" href={withCountry(`/packages?destination=${encodeURIComponent(d.title)}`)}>
                  {d.title}
                </Link>
              </li>
            ))}
          </ul>
        </FooterGroup>

        <FooterGroup title="Company" open={openSection === "company"} onToggle={() => toggle("company")}>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li><Link className="hover:text-foreground" href="/packages">Explore Packages</Link></li>
            <li><Link className="hover:text-foreground" href="/destinations">Destinations</Link></li>
            <li><Link className="hover:text-foreground" href="/login">Traveler Login</Link></li>
            <li><Link className="hover:text-foreground" href="/register">Create Account</Link></li>
            <li><Link className="hover:text-foreground" href="/faq">FAQ</Link></li>
            <li><Link className="hover:text-foreground" href="/privacy-policy">Privacy Policy</Link></li>
            <li><Link className="hover:text-foreground" href="/terms-and-conditions">Terms &amp; Conditions</Link></li>
          </ul>
        </FooterGroup>
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-1 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:px-6 sm:py-5 sm:text-sm lg:px-8">
          <p>© {new Date().getFullYear()} {appConfig.appName}. All rights reserved.</p>
          <p>Made for explorers · Powered by {appConfig.appName}</p>
        </div>
      </div>
    </footer>
  );
}

/** Footer link group: a tap-to-open section on phones, a plain column from md up. */
function FooterGroup({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <div className="border-t border-border md:border-0">
      <h4 className="text-sm font-semibold">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-12 w-full items-center justify-between text-left md:pointer-events-none md:mb-3 md:min-h-0">
          {title}
          <ChevronDown className={cn("size-4 text-muted-foreground transition-transform md:hidden", open && "rotate-180")} />
        </button>
      </h4>
      <div className={cn("pb-4 md:block md:pb-0 [&_a]:inline-block [&_a]:py-1 md:[&_a]:py-0", open ? "block" : "hidden")}>{children}</div>
    </div>
  );
}
