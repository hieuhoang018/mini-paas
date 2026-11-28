import { ApiError, apiErrorFromBody, apiUnreachable } from "./api-error";

/**
 * Server components call the API directly; the browser calls the same-origin /api proxy
 * (see next.config.ts), so it never needs the API's address or any credentials.
 */
function baseUrl(): string {
  if (typeof window !== "undefined") return "";
  return process.env.API_URL ?? "http://127.0.0.1:3001";
}

export interface RequestOptions {
  method?: "GET" | "POST" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  signal?: AbortSignal;
}

function withQuery(path: string, query: RequestOptions["query"]): string {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

/** JSON request to `/api/v1/...`. Throws ApiError with a user-safe message on any failure. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, query, signal } = options;
  let res: Response;
  try {
    res = await fetch(`${baseUrl()}/api/v1${withQuery(path, query)}`, {
      method,
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw apiUnreachable();
  }

  const text = await res.text();
  let parsed: unknown = undefined;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }
  if (!res.ok) {
    // The Next proxy answers 500 with a non-JSON body when the API is down.
    if (res.status >= 500 && typeof parsed !== "object") throw apiUnreachable();
    throw apiErrorFromBody(res.status, parsed);
  }
  if (typeof parsed !== "object" || parsed === null) {
    throw new ApiError(
      res.status,
      "UNEXPECTED_RESPONSE",
      "The API answered with an unexpected response.",
    );
  }
  return parsed as T;
}
