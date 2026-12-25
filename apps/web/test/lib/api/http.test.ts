import { afterEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "../../../src/lib/api/http";

function respond(status: number, body: unknown) {
  const fetchMock = vi.fn(
    async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("apiRequest", () => {
  it("calls the same-origin proxy from the browser, with query and JSON body", async () => {
    const fetchMock = respond(202, { status: "DELETING" });
    await apiRequest("/projects/p1", {
      method: "DELETE",
      query: { confirm: "shop", skip: undefined },
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/projects/p1?confirm=shop",
      expect.objectContaining({ method: "DELETE" }),
    );

    respond(201, { id: "p1" });
    await apiRequest("/projects", { method: "POST", body: { name: "Shop" } });
    const init = (vi.mocked(fetch).mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.body).toBe('{"name":"Shop"}');
    expect(init.headers).toEqual({ "content-type": "application/json" });
  });

  it("returns nothing for 204", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 204 })),
    );
    await expect(apiRequest("/invites/i1", { method: "DELETE" })).resolves.toBeUndefined();
  });

  it("sends the browser to sign-in when the session has ended", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    respond(401, { error: { code: "UNAUTHORIZED", message: "Sign in to continue" } });
    await expect(apiRequest("/projects")).rejects.toMatchObject({ status: 401 });
    expect(assign).toHaveBeenCalledWith("/sign-in");
  });

  it("turns an error body into an ApiError", async () => {
    respond(409, { error: { code: "SLUG_TAKEN", message: "That name is taken" } });
    await expect(apiRequest("/projects")).rejects.toMatchObject({
      status: 409,
      code: "SLUG_TAKEN",
      message: "That name is taken",
    });
  });

  it("reports the API as unreachable when the network fails or the proxy can't connect", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("fetch failed"))),
    );
    await expect(apiRequest("/projects")).rejects.toMatchObject({ code: "API_UNREACHABLE" });

    respond(500, "Internal Server Error");
    await expect(apiRequest("/projects")).rejects.toMatchObject({ code: "API_UNREACHABLE" });
  });
});
