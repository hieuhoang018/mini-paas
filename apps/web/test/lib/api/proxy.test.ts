import { afterEach, describe, expect, it, vi } from "vitest";
import { proxyToApi } from "../../../src/lib/api/proxy";

const API = "http://api.test:3001";

function stubFetch(response: Response | Error) {
  const fetchMock = vi.fn(async () => {
    if (response instanceof Error) throw response;
    return response;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("proxyToApi", () => {
  it("forwards path, query, method, and body to the API given at call time", async () => {
    const fetchMock = stubFetch(Response.json({ deploymentId: "d1" }, { status: 202 }));
    const res = await proxyToApi(
      new Request("http://web.test/api/v1/applications/a1/deployments?x=1", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: "secret=1" },
        body: JSON.stringify({ image: "nginx:1.29-alpine" }),
      }),
      API,
    );

    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ deploymentId: "d1" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${API}/api/v1/applications/a1/deployments?x=1`);
    expect(init.method).toBe("POST");
    expect(new TextDecoder().decode(init.body as ArrayBuffer)).toBe(
      '{"image":"nginx:1.29-alpine"}',
    );
    // Only content headers go upstream; cookies stay behind.
    expect([...(init.headers as Headers).keys()]).toEqual(["content-type"]);
  });

  it("forwards only the API's auth cookies, the origin, and the client address", async () => {
    const fetchMock = stubFetch(new Response(null, { status: 204 }));
    await proxyToApi(
      new Request("http://web.test/api/v1/auth/sign-out", {
        method: "POST",
        headers: {
          cookie: "theme=dark; mp_session=tok; other=1; mp_oauth=sig",
          origin: "http://web.test",
          "x-forwarded-for": "203.0.113.7",
          authorization: "Bearer nope",
        },
      }),
      API,
    );
    const headers = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]
      .headers as Headers;
    expect(headers.get("cookie")).toBe("mp_session=tok; mp_oauth=sig");
    expect(headers.get("origin")).toBe("http://web.test");
    expect(headers.get("x-forwarded-for")).toBe("203.0.113.7");
    expect(headers.has("authorization")).toBe(false);
  });

  it("passes redirects and cookies back, and answers 204 without a body", async () => {
    const upstream = new Response(null, {
      status: 302,
      headers: { location: "https://github.com/login/oauth/authorize?x=1" },
    });
    upstream.headers.append("set-cookie", "mp_oauth=sig; HttpOnly; SameSite=Lax; Path=/");
    upstream.headers.append("set-cookie", "mp_session=; Max-Age=0; Path=/");
    stubFetch(upstream);
    const res = await proxyToApi(new Request("http://web.test/api/v1/auth/github/start"), API);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://github.com/login/oauth/authorize?x=1");
    expect(res.headers.getSetCookie()).toEqual([
      "mp_oauth=sig; HttpOnly; SameSite=Lax; Path=/",
      "mp_session=; Max-Age=0; Path=/",
    ]);

    stubFetch(new Response(null, { status: 204 }));
    const empty = await proxyToApi(
      new Request("http://web.test/api/v1/invites/i1", { method: "DELETE" }),
      API,
    );
    expect(empty.status).toBe(204);
    expect(empty.body).toBeNull();
  });

  it("passes API errors through unchanged", async () => {
    stubFetch(
      Response.json({ error: { code: "NOT_FOUND", message: "Not found" } }, { status: 404 }),
    );
    const res = await proxyToApi(new Request("http://web.test/api/v1/applications/x"), API);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: "NOT_FOUND", message: "Not found" } });
  });

  it("answers 502 API_UNREACHABLE when the API is down", async () => {
    stubFetch(new TypeError("fetch failed"));
    const res = await proxyToApi(new Request("http://web.test/api/v1/me"), API);
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ error: { code: "API_UNREACHABLE" } });
  });
});
