export interface CookieOptions {
  /** Seconds until the browser drops it; omit for a session cookie, 0 to delete. */
  maxAgeSeconds?: number;
  /** Set unless the dashboard is served over plain http on loopback. */
  secure: boolean;
}

/** Reads a Cookie header into name → value (first occurrence wins, values not decoded). */
export function parseCookies(header: string | undefined): Map<string, string> {
  const cookies = new Map<string, string>();
  if (!header) return cookies;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index <= 0) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (name && !cookies.has(name)) cookies.set(name, value);
  }
  return cookies;
}

/**
 * A Set-Cookie value. Always HttpOnly, SameSite=Lax, Path=/ (ADR 0002). `value` must be a
 * cookie-safe token (MiniPaaS only sets base64url values).
 */
export function serializeCookie(name: string, value: string, options: CookieOptions): string {
  if (!/^[A-Za-z0-9_.-]*$/.test(value)) throw new Error(`cookie ${name}: unsafe value`);
  const parts = [`${name}=${value}`, "Path=/", "HttpOnly", "SameSite=Lax"];
  if (options.maxAgeSeconds !== undefined) parts.push(`Max-Age=${options.maxAgeSeconds}`);
  if (options.secure) parts.push("Secure");
  return parts.join("; ");
}

export const clearCookie = (name: string, secure: boolean): string =>
  serializeCookie(name, "", { maxAgeSeconds: 0, secure });
