import { NextResponse } from "next/server";
import { toPortalCookieHeader, voibeeResponseHeaders } from "@/lib/auth-cookies";

async function proxy(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const portalUrl = process.env.PORTAL_API_URL;
  const business = process.env.PORTAL_BUSINESS_SLUG;
  if (!portalUrl || !business) return NextResponse.json({ success: false, message: "Authentication service is not configured" }, { status: 503 });

  const { path } = await context.params;
  const url = new URL(`/api/auth/${path.map(encodeURIComponent).join("/")}`, `${portalUrl.replace(/\/$/, "")}/`);
  url.search = new URL(request.url).search;
  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  const cookie = toPortalCookieHeader(request.headers.get("cookie"));
  if (contentType) headers.set("content-type", contentType);
  if (cookie) headers.set("cookie", cookie);
  // next-auth/react signIn({ redirect: false }) asks for a JSON { url } answer
  // instead of a redirect; without this header the Portal answers 302 to its
  // own origin and the browser fetch fails with a CORS error.
  const returnRedirect = request.headers.get("x-auth-return-redirect");
  if (returnRedirect) headers.set("x-auth-return-redirect", returnRedirect);
  headers.set("x-business-slug", business);
  headers.set("x-portal-client", "voibee-site");

  const response = await fetch(url, {
    method: request.method,
    headers,
    body: request.method === "GET" || request.method === "HEAD" ? undefined : await request.arrayBuffer(),
    redirect: "manual",
    cache: "no-store",
  });

  // Both apps use the same Portal authentication service in local
  // development. Only customer-facing roles may be exposed to Voibee's
  // SessionProvider; tenant staff must sign in to the Travel Portal instead.
  if (request.method === "GET" && path.join("/") === "session" && response.ok) {
    const session = await response.json().catch(() => null);
    const role = session?.user?.role;
    // Keep the Portal's refreshed session cookie (rolling expiry), renamed for Voibee.
    const headers = voibeeResponseHeaders(response.headers);
    headers.delete("content-length"); headers.delete("content-encoding");
    if (role !== "tenant_traveler" && role !== "tenant_partner") {
      return NextResponse.json(null, { status: response.status, headers });
    }
    return NextResponse.json(session, { status: response.status, headers });
  }

  // Sign-in / sign-out answer with a URL on the Portal's origin; send the
  // browser back to the same page on Voibee instead.
  const local = (value: string) => { try { const url = new URL(value); return new URL(`${url.pathname}${url.search}`, new URL(request.url).origin).toString(); } catch { return value; } };
  const outgoing = voibeeResponseHeaders(response.headers);
  const location = outgoing.get("location");
  if (location) outgoing.set("location", local(location));
  if (request.method === "POST" && (response.headers.get("content-type") || "").includes("application/json")) {
    const payload = await response.json().catch(() => null) as { url?: string } | null;
    outgoing.delete("content-length"); outgoing.delete("content-encoding");
    if (payload && typeof payload.url === "string") {
      // After signing out, Voibee's home page (the Portal's "/" leads to its own login).
      const url = path[0] === "signout" ? new URL("/", new URL(request.url).origin).toString() : local(payload.url);
      return NextResponse.json({ ...payload, url }, { status: response.status, headers: outgoing });
    }
    return NextResponse.json(payload, { status: response.status, headers: outgoing });
  }
  return new NextResponse(response.body, { status: response.status, headers: outgoing });
}

export const GET = proxy;
export const POST = proxy;
