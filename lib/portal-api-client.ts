/**
 * Browser client for the shared Travels Portal storefront API.
 *
 * A business slug selects the tenant configuration on the Portal. It is an
 * identifier, not a credential: supplier and Razorpay secrets remain only on
 * the Travels Portal server.
 */
const portalBaseUrl = (process.env.NEXT_PUBLIC_PORTAL_API_URL || process.env.NEXT_PUBLIC_PORTAL_URL || "http://127.0.0.1:3001").replace(/\/$/, "");
const businessSlug = process.env.NEXT_PUBLIC_PORTAL_BUSINESS_SLUG || "voibee";

export function portalFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  headers.set("x-business-slug", businessSlug);
  return fetch(`${portalBaseUrl}${path}`, { ...init, headers });
}

/**
 * Auth calls (OTP request, registration) go through Voibee's own
 * `/api/auth/*` proxy: it adds the business slug and the `x-portal-client`
 * marker the Portal uses for the public-site role policy, and keeps the
 * request same-origin (the Portal does not allow cross-origin auth calls).
 */
export function authFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  return fetch(path, { ...init, headers });
}

/**
 * Signed-in traveller calls: same-origin, through Voibee's `/api/*` proxy,
 * which adds the business slug and hands the traveller session cookie to the
 * Portal. A direct cross-origin call to the Portal would carry no session.
 */
export function sessionFetch(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  return fetch(path, { ...init, headers, credentials: "same-origin" });
}

export async function portalFlightJson<T>(path: string, init: RequestInit = {}) {
  const response = await portalFetch(path, init);
  const payload = await response.json() as T;
  return { response, payload };
}

// Kept as an explicit alias at flight call-sites while the storefront is
// progressively moved away from the former local API proxy.
export const portalFlightFetch = portalFetch;
