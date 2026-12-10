import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { toPortalCookieHeader } from "@/lib/auth-cookies";

/**
 * Next.js 16 Proxy (formerly Middleware). Optimistic auth gate only — it just
 * checks for the presence of an Auth.js session cookie and redirects guests
 * away from protected areas. Authoritative role checks live in each dashboard
 * layout via `requireRole()` (see lib/session.ts).
 */
const PROTECTED = [/^\/admin(?:\/|$)/, /^\/partner(?:\/|$)/, /^\/traveler(?:\/|$)/];
const COUNTRY_HEADERS = [
  "x-vercel-ip-country",
  "cf-ipcountry",
  "cloudfront-viewer-country",
  "x-country-code",
];
function hasSessionCookie(req: NextRequest) {
  return (
    req.cookies.has("voibee-auth.session-token") ||
    req.cookies.has("__Secure-voibee-auth.session-token")
  );
}

function countryCode(req: NextRequest) {
  for (const header of COUNTRY_HEADERS) {
    const value = req.headers.get(header)?.trim().toUpperCase();
    if (value && /^[A-Z]{2}$/.test(value)) return value;
  }

  return "IN";
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    // Flight search and airport autocomplete use the local server proxy so
    // the browser can receive normalized JSON from the tenant portal.
    if (pathname.startsWith("/api/flights/")) return NextResponse.next();
    // Auth.js responses are filtered by the local catch-all route so a
    // Travel Portal staff cookie cannot become a Voibee customer session.
    if (pathname.startsWith("/api/auth/")) return NextResponse.next();
    const base = process.env.PORTAL_API_URL;
    const slug = process.env.PORTAL_BUSINESS_SLUG;
    if (!base || !slug) return NextResponse.json({ message: "Portal connection is not configured" }, { status: 503 });
    const target = new URL(pathname + req.nextUrl.search, base);
    const forwarded = new Headers(req.headers);
    forwarded.set("x-business-slug", slug);
    // The traveller session is stored as voibee-auth.* on this site (so a
    // portal login on the same host cannot replace it). Hand it to the portal
    // under the name it expects, and drop any portal staff cookie.
    const cookie = toPortalCookieHeader(req.headers.get("cookie"));
    if (cookie) forwarded.set("cookie", cookie); else forwarded.delete("cookie");
    // Lets Travels Portal apply the public-site role policy to credential
    // requests without affecting direct portal logins.
    if (pathname.startsWith("/api/auth/")) forwarded.set("x-portal-client", "voibee-site");
    return NextResponse.rewrite(target, { request: { headers: forwarded } });
  }
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const portal = process.env.NEXT_PUBLIC_PORTAL_URL;
    if (!portal) return new NextResponse("Portal URL is not configured", { status: 503 });
    return NextResponse.redirect(new URL(pathname + req.nextUrl.search, portal));
  }

  const isProtected = PROTECTED.some((re) => re.test(pathname));

  if (isProtected && !hasSessionCookie(req)) {
    const url = new URL("/login", req.url);
    url.searchParams.set("c", req.nextUrl.searchParams.get("c") ?? countryCode(req));
    url.searchParams.set("callbackUrl", `${pathname}${req.nextUrl.search}`);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)"],
};
