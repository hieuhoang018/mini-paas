import { isLoopbackHost } from "./is-loopback-host.js";

/** Decides whether a state-changing request's `Origin` header is acceptable (CSRF). */
export type OriginPolicy = (origin: string | undefined) => boolean;

/** GitHub sign-in: only the dashboard's own origin, and the header is required. */
export const exactOriginPolicy =
  (dashboardOrigin: string): OriginPolicy =>
  (origin) =>
    origin === dashboardOrigin;

/**
 * Dev auth: curl sends no Origin and is allowed (the API is loopback-only); a browser on any
 * non-loopback site is refused, so a web page can't drive the local admin.
 */
export const devOriginPolicy: OriginPolicy = (origin) => {
  if (origin === undefined) return true;
  try {
    const url = new URL(origin);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      isLoopbackHost(url.hostname.replace(/^\[(.*)\]$/, "$1"))
    );
  } catch {
    return false;
  }
};
