import type { ApiErrorBody } from "@minipaas/contracts";

/** Request headers worth forwarding. Nothing else (cookies, auth, host) goes to the API. */
const FORWARDED = ["accept", "content-type"];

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

  const out = new Headers();
  const type = upstream.headers.get("content-type");
  if (type) out.set("content-type", type);
  out.set("cache-control", "no-store");
  return new Response(await upstream.arrayBuffer(), { status: upstream.status, headers: out });
}
