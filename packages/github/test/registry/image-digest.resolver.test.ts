import { describe, expect, it } from "vitest";
import { RegistryUnavailableError } from "../../src/errors/registry.error.js";
import { createImageDigestResolver } from "../../src/registry/image-digest.resolver.js";
import { empty, fakeFetch, json } from "../helpers/fake-fetch.js";

const DIGEST = `sha256:${"ab".repeat(32)}`;
const SHA = "4f0c1b2a3d4e5f60718293a4b5c6d7e8f9012345";
const MANIFEST = `https://ghcr.io/v2/octo/hello/manifests/${SHA}`;
const challenge = {
  "www-authenticate":
    'Bearer realm="https://ghcr.io/token",service="ghcr.io",scope="repository:octo/hello:pull"',
};

/** GHCR as observed: 401 + challenge, then an anonymous token, then the manifest answer. */
function ghcr(tokenAnswer: () => Response, manifestAnswer: () => Response) {
  return fakeFetch([
    [
      `HEAD ${MANIFEST}`,
      (call) => (call.headers.authorization ? manifestAnswer() : empty(401, challenge)),
    ],
    ["GET https://ghcr.io/token", tokenAnswer],
  ]);
}

describe("image digest resolver", () => {
  it("resolves a public tag through the anonymous token flow", async () => {
    const fake = ghcr(
      () => json({ token: "anon" }),
      () => empty(200, { "docker-content-digest": DIGEST }),
    );
    const resolver = createImageDigestResolver({ fetch: fake.fetch });

    expect(resolver.registryHost).toBe("ghcr.io");
    expect(await resolver.resolve("octo/hello", SHA)).toEqual({ status: "found", digest: DIGEST });
    expect(fake.calls.map((c) => c.url)).toEqual([
      MANIFEST,
      "https://ghcr.io/token?service=ghcr.io&scope=repository%3Aocto%2Fhello%3Apull",
      MANIFEST,
    ]);
    expect(fake.calls[2]?.headers).toMatchObject({
      authorization: "Bearer anon",
      "user-agent": "minipaas",
    });
    expect(fake.calls[0]?.headers.accept).toContain("application/vnd.oci.image.index.v1+json");
  });

  it("reports a missing tag on a readable repository as not_found", async () => {
    const fake = ghcr(
      () => json({ token: "anon" }),
      () => empty(404),
    );
    const resolver = createImageDigestResolver({ fetch: fake.fetch });
    expect(await resolver.resolve("octo/hello", SHA)).toEqual({ status: "not_found" });
  });

  it("reports a private or missing package as denied (token refused, as GHCR does)", async () => {
    const fake = ghcr(
      () => json({ errors: [{ code: "DENIED" }] }, 403),
      () => empty(200),
    );
    const resolver = createImageDigestResolver({ fetch: fake.fetch });
    expect(await resolver.resolve("octo/hello", SHA)).toEqual({ status: "denied" });
  });

  it("reports denied when the token doesn't grant the pull", async () => {
    const fake = ghcr(
      () => json({ access_token: "anon" }),
      () => empty(403),
    );
    const resolver = createImageDigestResolver({ fetch: fake.fetch });
    expect(await resolver.resolve("octo/hello", SHA)).toEqual({ status: "denied" });
  });

  it("works with a local registry that needs no auth", async () => {
    const fake = fakeFetch([
      [
        "HEAD http://127.0.0.1:5000/v2/octo/hello/manifests/v1",
        () => empty(200, { "docker-content-digest": DIGEST }),
      ],
    ]);
    const resolver = createImageDigestResolver({
      registryUrl: "http://127.0.0.1:5000",
      fetch: fake.fetch,
    });
    expect(resolver.registryHost).toBe("127.0.0.1:5000");
    expect(await resolver.resolve("octo/hello", "v1")).toEqual({ status: "found", digest: DIGEST });
  });

  it.each([
    ["an uppercase repository", "Octo/Hello", SHA],
    ["a path in the tag", "octo/hello", "../../token"],
    ["an empty tag", "octo/hello", ""],
  ])("rejects %s without a request", async (_, repository, tag) => {
    const fake = fakeFetch([]);
    const resolver = createImageDigestResolver({ fetch: fake.fetch });
    expect(await resolver.resolve(repository, tag)).toEqual({ status: "invalid" });
    expect(fake.calls).toEqual([]);
  });

  it("refuses a plain-http token realm on another host", async () => {
    const fake = fakeFetch([
      [
        `HEAD ${MANIFEST}`,
        () => empty(401, { "www-authenticate": 'Bearer realm="http://evil.test/token"' }),
      ],
    ]);
    const resolver = createImageDigestResolver({ fetch: fake.fetch });
    await expect(resolver.resolve("octo/hello", SHA)).rejects.toBeInstanceOf(
      RegistryUnavailableError,
    );
    expect(fake.calls).toHaveLength(1);
  });

  it.each([
    ["a 5xx answer", () => empty(503)],
    ["no digest header", () => empty(200)],
    ["a malformed digest", () => empty(200, { "docker-content-digest": "md5:abc" })],
    [
      "a network failure",
      () => {
        throw new TypeError("fetch failed");
      },
    ],
  ])("throws a retryable error on %s", async (_, answer) => {
    const fake = ghcr(() => json({ token: "anon" }), answer);
    const resolver = createImageDigestResolver({ fetch: fake.fetch });
    await expect(resolver.resolve("octo/hello", SHA)).rejects.toBeInstanceOf(
      RegistryUnavailableError,
    );
  });

  it("throws a retryable error when the token endpoint fails", async () => {
    const fake = ghcr(
      () => empty(500),
      () => empty(200),
    );
    const resolver = createImageDigestResolver({ fetch: fake.fetch });
    await expect(resolver.resolve("octo/hello", SHA)).rejects.toBeInstanceOf(
      RegistryUnavailableError,
    );
  });
});
