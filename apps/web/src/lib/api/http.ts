import { ApiError, apiErrorFromBody, apiUnreachable } from "./api-error";
import { SESSION_COOKIE } from "@/lib/auth/auth-cookies";
import { apiUrl } from "./api-url";

const inBrowser = () => typeof window !== "undefined";

/**
 * Server components call the API directly; the browser calls the same-origin /api proxy
 * (src/app/api/[...path]/route.ts), so it never needs the API's address.
 */
function baseUrl(): string {
  return inBrowser() ? "" : apiUrl();
}

/**
 * The browser's cookie travels through the proxy. On the server, pass the session cookie of
 * the request being rendered, and nothing else.
 */
async function sessionHeaders(): Promise<Record<string, string>> {
  if (inBrowser()) return {};
  const { cookies } = await import("next/headers");
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? { cookie: `${SESSION_COOKIE}=${token}` } : {};
}

/** Where the dashboard sends anyone whose session is missing or has ended. */
export const SIGN_IN_PATH = "/sign-in";

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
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
      headers: {
        ...(await sessionHeaders()),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw apiUnreachable();
  }

  // The session ended while the page was open: start again from sign-in.
  if (res.status === 401 && inBrowser()) window.location.assign(SIGN_IN_PATH);
  if (res.status === 204) return undefined as T;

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
    // A non-JSON 5xx means something between us and the API failed, not the API itself.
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
