"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useSession, signOut } from "next-auth/react";
import {
  Menu,
  X,
  LayoutDashboard,
  LogOut,
  UserCircle,
  Headset,
  House,
  Luggage,
  UsersRound,
  ArrowLeft,
  Heart,
  Settings,
  CircleHelp,
  Mail,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import Image from "next/image";
import { NotificationMenu } from "@/components/site/notification-menu";
import { CurrencySelector } from "@/components/currency/currency-selector";
import { appConfig } from "@/app/app,config";
import { HomeScreenSkeleton } from "@/components/site/home-screen-skeleton";
import { ActivityIcon, BookingsIcon, CirclesIcon, FlightIcon, HolidayIcon, HomeIcon, HotelIcon } from "@/components/site/nav-icons";

const NAV_LINKS = [
  { href: "/", label: "Home", Icon: HomeIcon },
  { href: "/packages", label: "Holidays", Icon: HolidayIcon },
  { href: "/flights", label: "Flights", Icon: FlightIcon },
  { href: "/hotels", label: "Hotels", Icon: HotelIcon },
  { href: "/vibe-circles", label: "Voibee Circles", Icon: CirclesIcon },
  // { href: "/customize-trip", label: "Customize trip" },
  { href: "/activities", label: "Activities", Icon: ActivityIcon },
];
const isActiveLink = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

function dashboardPath(role?: string) {
  if (role === "admin") return "/admin";
  if (role === "partner" || role === "tenant_partner") return "/partner";
  return "/traveler";
}

const appLogo = "/voibee-logo.png";
const supportNumber = appConfig.mobile.replace(/\D/g, "");

function MobileBottomNavigation({ country }: { country?: string }) {
  const pathname = usePathname();
  const withCountry = (href: string) =>
    country ? `${href}${href.includes("?") ? "&" : "?"}c=${encodeURIComponent(country)}` : href;
  // Bottom tab bar of the mobile app. My Bookings and Profile sign the user in first.
  const links = [
    { href: "/", label: "Home", icon: House, match: (path: string) => path === "/" },
    { href: "/traveler/bookings", label: "My Bookings", icon: Luggage, match: (path: string) => path.startsWith("/traveler/bookings") },
    { href: "/vibe-circles", label: "Voibee Circles", icon: UsersRound, match: (path: string) => path.startsWith("/vibe-circles") },
    { href: "/traveler", label: "Profile", icon: UserCircle, match: (path: string) => path === "/traveler" || path.startsWith("/traveler/wishlist") },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-[60] border-t border-border/80 bg-white/95 px-2 pb-[max(env(safe-area-inset-bottom),0.5rem)] pt-2 shadow-[0_-8px_24px_rgba(15,23,42,0.1)] backdrop-blur md:hidden rounded-t-xl"
    >
      <div className="mx-auto mb-2 grid max-w-lg grid-cols-4">
        {links.map(({ href, label, icon: Icon, match }) => {
          const isActive = match(pathname);

          return (
            <Link
              key={label}
              href={href.startsWith("/traveler") ? href : withCountry(href)}
              className={cn(
                "flex min-h-14 flex-col items-center justify-center rounded-xl px-1 text-center text-[11px] font-semibold transition-colors",
                isActive ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-slate-100 hover:text-foreground",
              )}
              aria-current={isActive ? "page" : undefined}
            >
              <span className="flex size-7 items-center justify-center rounded-lg">
                <Icon className="size-6" strokeWidth={isActive ? 2.5 : 2} />
              </span>
              <span className="truncate">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function Navbar({ showMobileNavigation = true }: { showMobileNavigation?: boolean }) {
  const { data: session } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const [country, setCountry] = useState<string | undefined>();
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [openingHome, setOpeningHome] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const user = session?.user;
  const isTraveler = user?.role === "traveler" || user?.role === "tenant_traveler";
  const profilePath = isTraveler ? "/traveler" : dashboardPath(user?.role);
  const showBackButton = pathname.startsWith("/packages/");
  const withCountry = (href: string) =>
    country ? `${href}${href.includes("?") ? "&" : "?"}c=${encodeURIComponent(country)}` : href;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setCountry(new URLSearchParams(window.location.search).get("c")?.toUpperCase() || undefined);
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!openingHome || pathname !== "/") return;
    const timer = window.setTimeout(() => setOpeningHome(false), 350);
    return () => window.clearTimeout(timer);
  }, [openingHome, pathname]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  useEffect(() => {
    if (!profileOpen) return;
    const close = (event: MouseEvent) => {
      if (!profileRef.current?.contains(event.target as Node)) setProfileOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [profileOpen]);

  const goBack = () => {
    if (window.history.length > 1) {
      router.back();
      return;
    }
    router.push("/");
  };

  return (
    <>
    {openingHome ? (
      <div className="fixed inset-0 z-[100] overflow-y-auto bg-white" role="status" aria-live="polite">
        <HomeScreenSkeleton />
      </div>
    ) : null}
    <header className="sticky top-0 z-50 sm:shadow-[0_1px_12px_rgba(15,23,42,0.05)]">
      <div className="hidden bg-white text-black/80 md:block md:border-b md:border-border/70">
        <div className=" mx-auto flex h-10 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <a
            href={`tel:+${supportNumber}`}
            className="group inline-flex min-w-0 items-center gap-2 text-xs font-semibold text-slate-600 transition-colors "
          >
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-black">
              <Headset className="size-3.5" />
            </span>
            <span className="hidden  sm:inline text-black">Need help?</span>
            <span className="truncate text-primary underline">Contact us</span>
          </a>
          <div className="flex items-center gap-2">
            <CurrencySelector className="gap-1.5 [&>select]:h-8 [&>select]:rounded-full  [&>select]:bg-white/80 [&>select]:px-3 [&>select]:text-xs " />
          </div>
        </div>
      </div>
      <div className="bg-white md:glass md:border-b md:border-border/70 md:bg-card/95 pt-4 md:pt-0">
        <nav className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 md:h-18 md:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            {showBackButton ? (
              <Button variant="ghost" size="icon" onClick={goBack} aria-label="Go back" className="shrink-0 md:hidden">
                <ArrowLeft className="size-5" />
              </Button>
            ) : null}
            <Link
              href="/"
              onClick={(event) => {
                if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && pathname !== "/") setOpeningHome(true);
              }}
              className="flex items-center gap-2 font-extrabold text-2xl text-primary"
            >
              <Image
                src={appLogo}
                alt="Voibee Global Travel Experts"
                width={214}
                height={84}
                loading="eager"
                unoptimized
                sizes="(max-width: 767px) 128px, 154px"
                className="h-9 w-auto md:h-11 lg:h-12"
              />
            </Link>
          </div>

          <div className="hidden items-center gap-1 md:flex">
            {NAV_LINKS.map(({ href, label, Icon }) => (
              <Link
                key={`${href}-${label}`}
                href={withCountry(href)}
                aria-current={isActiveLink(pathname, href) ? "page" : undefined}
                className={cn("flex flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-center text-xs leading-tight transition-colors hover:bg-secondary/60 hover:text-foreground lg:px-3 lg:text-sm", isActiveLink(pathname, href) ? "font-semibold text-primary" : "text-muted-foreground")}
              >
                <Icon className="size-7 shrink-0 lg:size-8" />
                {label}
              </Link>
            ))}
            {isTraveler ? (
              <Link
                href="/traveler/bookings"
                aria-current={pathname.startsWith("/traveler/bookings") ? "page" : undefined}
                className={cn("flex flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-center text-xs leading-tight transition-colors hover:bg-secondary/60 hover:text-foreground lg:px-3 lg:text-sm", pathname.startsWith("/traveler/bookings") ? "font-semibold text-primary" : "text-muted-foreground")}
              >
                <BookingsIcon className="size-7 shrink-0 lg:size-8" />
                My Bookings
              </Link>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {user ? <span className="hidden md:block"><NotificationMenu /></span> : null}
            <CurrencySelector className="gap-1 [&>select]:h-9 [&>select]:rounded-full [&>select]:px-2 [&>select]:text-xs md:hidden" />
            {/* <Button asChild variant="ghost" size="default">
                <Link href="/saved">
                  <HeartIcon className="size-4 text-pink-500" /> Saved
                </Link>
              </Button> */}
            {user ? (
              <div className="hidden items-center gap-2 md:flex">
                {isTraveler ? (
                  <>
                    <Button asChild variant="ghost" size="icon" aria-label="Wishlist">
                      <Link href="/traveler/wishlist"><Heart className="size-5" /></Link>
                    </Button>
                    <div ref={profileRef} className="relative">
                      <button
                        type="button"
                        aria-label="Open profile menu"
                        aria-expanded={profileOpen}
                        onClick={() => setProfileOpen((value) => !value)}
                        className="rounded-full outline-none ring-offset-2 transition focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <Avatar src={user.image} name={user.name ?? "User"} size={36} />
                      </button>
                      {profileOpen ? (
                        <div className="absolute right-0 top-full z-[70] mt-2 w-80 overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
                          <div className="flex items-center gap-3 border-b border-border px-4 py-4">
                            <Avatar src={user.image} name={user.name ?? "User"} size={44} />
                            <div className="min-w-0"><p className="truncate text-sm font-bold">{user.name || "Voibee traveler"}</p><p className="truncate text-xs text-muted-foreground">{user.email || "Your Voibee account"}</p></div>
                          </div>
                          <div className="space-y-1 p-2">
                            <div className="rounded-xl px-3 py-2.5"><p className="flex items-center gap-2 text-sm font-semibold"><Mail className="size-4 text-primary" /> Personal information</p><p className="mt-1 truncate pl-6 text-xs text-muted-foreground">{user.email || "No email address added"}</p></div>
                            <div className="rounded-xl px-3 py-2.5"><p className="flex items-center gap-2 text-sm font-semibold"><Settings className="size-4 text-primary" /> Settings</p><p className="mt-1 pl-6 text-xs text-muted-foreground">Manage preferences and notifications</p></div>
                            <a href="mailto:support@voibee.com?subject=Voibee%20support%20request" className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-secondary"><CircleHelp className="size-4 text-primary" /> Help &amp; support</a>
                            <button type="button" onClick={() => signOut({ callbackUrl: "/" })} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-destructive hover:bg-destructive/5"><LogOut className="size-4" /> Log out</button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </>
                ) : (
                  <>
                    <Button asChild variant="ghost" size="default"><Link href={profilePath}><LayoutDashboard className="size-4" /> Dashboard</Link></Button>
                    <Link href={profilePath} aria-label="Profile"><Avatar src={user.image} name={user.name ?? "User"} size={36} /></Link>
                    <Button variant="ghost" size="icon" aria-label="Sign out" onClick={() => signOut({ callbackUrl: "/" })}><LogOut className="size-4" /></Button>
                  </>
                )}
              </div>
            ) : (
              <div className="hidden items-center gap-2 md:flex">
                {/* <Button asChild variant="default" size="default">
                  <Link href="/register">Join Our Community</Link>
                </Button> */}
            
                <Button asChild variant="default" size="default" className="rounded-full px-6">
                  <Link href="/login">Log in <LogOut className="size-4" /></Link>
                </Button>
              </div>
            )}

            <Link
              href={user ? profilePath : "/login"}
              aria-label="Profile"
              className="flex size-10 items-center justify-center rounded-full text-primary transition-colors hover:bg-secondary md:hidden"
            >
              {user ? <Avatar src={user.image} name={user.name ?? "User"} size={30} /> : <UserCircle className="size-5" />}
            </Link>
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label="Menu"
              aria-controls="mobile-menu-drawer"
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <X className="size-5" /> : <Menu className="size-5" />}
            </Button>
          </div>
        </nav>
      </div>
    </header>
    <div
      className={cn(
        "fixed inset-0 z-[90] md:hidden",
        open ? "pointer-events-auto" : "pointer-events-none",
      )}
      aria-hidden={!open}
    >
      <button
        type="button"
        aria-label="Close menu"
        onClick={() => setOpen(false)}
        className={cn(
          "absolute inset-0 bg-slate-950/40 backdrop-blur-[1px] transition-opacity duration-300",
          open ? "opacity-100" : "opacity-0",
        )}
      />
      <aside
        id="mobile-menu-drawer"
        aria-label="Mobile menu"
        className={cn(
          "absolute inset-y-0 right-0 flex w-[min(86vw,360px)] flex-col bg-white px-5 pb-[max(env(safe-area-inset-bottom),1.25rem)] pt-[max(env(safe-area-inset-top),1.25rem)] shadow-2xl transition-transform duration-300 ease-out",
          open ? "translate-x-0" : "translate-x-full",
        )}
      >
        <div className="flex items-center justify-between border-b border-border pb-5">
          <Image src={appLogo} alt="Voibee Global Travel Experts" width={154} height={60} unoptimized className="h-9 w-auto" />
          <Button type="button" variant="ghost" size="icon" aria-label="Close menu" onClick={() => setOpen(false)}>
            <X className="size-5" />
          </Button>
        </div>
        <nav className="mt-5 flex flex-col gap-1" aria-label="Main navigation">
          {NAV_LINKS.map(({ href, label, Icon }) => (
            <Link
              key={`${href}-${label}`}
              href={withCountry(href)}
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 rounded-xl px-4 py-2.5 text-base font-semibold text-foreground transition-colors hover:bg-secondary hover:text-primary"
            >
              <Icon className="size-8 shrink-0" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="my-5 h-px bg-border" />
        {user ? (
          <div className="flex flex-col gap-2">
            <Link
              href={profilePath}
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 rounded-xl px-4 py-3 text-base font-semibold text-foreground hover:bg-secondary hover:text-primary"
            >
              <LayoutDashboard className="size-5" /> {user.role === "traveler" ? "Profile" : "Dashboard"}
            </Link>
            <button
              onClick={() => signOut({ callbackUrl: "/" })}
              className="flex items-center gap-3 rounded-xl px-4 py-3 text-left text-base font-semibold text-foreground hover:bg-secondary hover:text-primary"
            >
              <LogOut className="size-5" /> Sign out
            </button>
          </div>
        ) : (
          <div className="mt-auto space-y-3">
            <Link
              href="/login"
              onClick={() => setOpen(false)}
              className="flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-3 text-base font-bold text-primary"
            >
              <UserCircle className="size-5" /> Log in
            </Link>
            <Button asChild variant="default" className="h-12 w-full rounded-xl text-base">
              <Link href="/register" onClick={() => setOpen(false)}>
                Join Our Community
              </Link>
            </Button>
          </div>
        )}
      </aside>
    </div>
    {showMobileNavigation ? <MobileBottomNavigation country={country} /> : null}
    </>
  );
}
