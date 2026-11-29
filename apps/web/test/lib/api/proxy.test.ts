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
