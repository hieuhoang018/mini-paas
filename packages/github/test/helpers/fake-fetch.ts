import type { FetchLike } from "../../src/types/github.types.js";

export interface RecordedCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body?: string;
}

type Handler = (call: RecordedCall) => Response | Promise<Response>;

/**
 * A fetch that answers from handlers matched by "METHOD url-prefix" (first match wins) and
 * records each call. An unmatched call fails the test loudly.
 */
export function fakeFetch(routes: [string, Handler][]) {
  const calls: RecordedCall[] = [];
  const fetchFn: FetchLike = async (input, init) => {
    const call: RecordedCall = {
      url: input,
      method: init?.method ?? "GET",
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      ...(typeof init?.body === "string" ? { body: init.body } : {}),
    };
    calls.push(call);
    const route = routes.find(([key]) => {
      const [method, prefix] = key.split(" ") as [string, string];
      return method === call.method && input.startsWith(prefix);
    });
    if (!route) throw new Error(`unexpected request ${call.method} ${input}`);
    return route[1](call);
  };
  return { fetch: fetchFn, calls };
}

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

export const empty = (status: number, headers: Record<string, string> = {}) =>
  new Response(null, { status, headers });
