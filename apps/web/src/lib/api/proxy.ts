import type { ApiErrorBody } from "@minipaas/contracts";
import { authCookieHeader } from "@/lib/auth/auth-cookies";

/**
 * Request headers worth forwarding. `origin` lets the API refuse cross-site writes and
 * `x-forwarded-for` carries the browser's address for the sign-in rate limit. Other cookies,
 * auth headers, and host stay behind.
 */
const FORWARDED = ["accept", "content-type", "origin", "x-forwarded-for"];
const NO_BODY = new Set([204, 205, 304]);

/**
 * Forwards a browser request for `/api/...` to the platform API and returns its answer
 * unchanged. Reads the API's address per request, so `API_URL` works without a rebuild.
 */
export async function proxyToApi(request: Request, apiBase: string): Promise<Response> {
  const incoming = new URL(request.url);
  const target = `${apiBase}${incoming.pathname}${incoming.search}`;

  const headers = new Headers();
  for (const name of FORWARDED) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const cookie = authCookieHeader(request.headers.get("cookie"));
  if (cookie) headers.set("cookie", cookie);
  const hasBody = request.method !== "GET" && request.method !== "HEAD";

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
      cache: "no-store",
      redirect: "manual",
    });
  } catch {
    const body: ApiErrorBody = {
      error: { code: "API_UNREACHABLE", message: "Can't reach the MiniPaaS API." },
    };
    return Response.json(body, { status: 502 });
  }

  // Sign-in and sign-out set cookies and redirect (to GitHub or back to the dashboard).
  const out = new Headers();
  const type = upstream.headers.get("content-type");
  if (type) out.set("content-type", type);
  const location = upstream.headers.get("location");
  if (location) out.set("location", location);
  for (const cookie of upstream.headers.getSetCookie()) out.append("set-cookie", cookie);
  out.set("cache-control", "no-store");
  // A 204 (sign-out, revoked invite) can't carry a body, even an empty one.
  const body = NO_BODY.has(upstream.status) ? null : await upstream.arrayBuffer();
  return new Response(body, { status: upstream.status, headers: out });
}
