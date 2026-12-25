/**
 * The API's auth cookies (apps/api/src/constants/auth.ts). The dashboard never reads their
 * values; it only passes them between the browser and the API.
 */
export const SESSION_COOKIE = "mp_session";
export const SIGN_IN_COOKIE = "mp_oauth";

const AUTH_COOKIES = new Set([SESSION_COOKIE, SIGN_IN_COOKIE]);

/**
 * Keeps only the API's auth cookies from a `Cookie` header, so other cookies on this origin
 * never reach the API. Returns null when none are present.
 */
export function authCookieHeader(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  const kept = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter((part) => AUTH_COOKIES.has(part.slice(0, part.indexOf("=")).trim()));
  return kept.length > 0 ? kept.join("; ") : null;
}
