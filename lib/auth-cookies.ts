/**
 * Voibee keeps its own customer session cookies ("voibee-auth.*") and renames
 * them to the Travels Portal Auth.js names ("authjs.*") only on the way to the
 * Portal. Without this, a Travel Portal login on the same host (localhost in
 * development, or a shared parent domain) overwrote the traveller's
 * "authjs.session-token" and the traveller was signed out.
 */
const PORTAL_COOKIE = /^(__Secure-|__Host-)?authjs\./;
const VOIBEE_COOKIE = /^(__Secure-|__Host-)?voibee-auth\./;

export const VOIBEE_SESSION_COOKIES = ["voibee-auth.session-token", "__Secure-voibee-auth.session-token"];

/** Browser cookie header → cookie header for the Portal (Voibee auth cookies renamed, Portal's own dropped). */
export function toPortalCookieHeader(header: string | null | undefined) {
  return String(header || "").split(/;\s*/).filter(Boolean).flatMap((pair) => {
    const name = pair.slice(0, pair.indexOf("=") > -1 ? pair.indexOf("=") : pair.length);
    if (PORTAL_COOKIE.test(name)) return [];
    if (VOIBEE_COOKIE.test(name)) return [pair.replace(VOIBEE_COOKIE, "$1authjs.")];
    return [pair];
  }).join("; ");
}

/** Portal Set-Cookie value → Voibee Set-Cookie value. */
export function toVoibeeSetCookie(value: string) {
  return value.replace(/^(\s*)(__Secure-|__Host-)?authjs\./, "$1$2voibee-auth.");
}

/** Copies a Portal response's headers for the browser with the auth cookies renamed. */
export function voibeeResponseHeaders(source: Headers) {
  const headers = new Headers();
  source.forEach((value, key) => { if (key.toLowerCase() !== "set-cookie") headers.append(key, value); });
  source.getSetCookie().forEach((cookie) => headers.append("set-cookie", toVoibeeSetCookie(cookie)));
  return headers;
}
