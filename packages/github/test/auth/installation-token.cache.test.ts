import { describe, expect, it, vi } from "vitest";
import { createInstallationTokenCache } from "../../src/auth/installation-token.cache.js";

const T0 = new Date("2026-12-01T12:00:00Z").getTime();

function setup() {
  let now = T0;
  let n = 0;
  const mint = vi.fn(async (_installationId: bigint) => ({
    token: `ghs_token${(n += 1)}`,
    expiresAt: new Date(now + 60 * 60_000),
  }));
  const cache = createInstallationTokenCache(mint, () => new Date(now));
  return { cache, mint, advance: (ms: number) => (now += ms) };
}

describe("installation token cache", () => {
  it("reuses a token until 5 minutes before it expires", async () => {
    const { cache, mint, advance } = setup();
    expect(await cache.get(1n)).toBe("ghs_token1");
    advance(54 * 60_000);
    expect(await cache.get(1n)).toBe("ghs_token1");
    advance(2 * 60_000);
    expect(await cache.get(1n)).toBe("ghs_token2");
    expect(mint).toHaveBeenCalledTimes(2);
  });

  it("keeps one token per installation", async () => {
    const { cache, mint } = setup();
    await cache.get(1n);
    await cache.get(2n);
    await cache.get(1n);
    expect(mint.mock.calls.map(([id]) => id)).toEqual([1n, 2n]);
  });

  it("shares one request between concurrent callers", async () => {
    const { cache, mint } = setup();
    const tokens = await Promise.all([cache.get(1n), cache.get(1n), cache.get(1n)]);
    expect(new Set(tokens)).toEqual(new Set(["ghs_token1"]));
    expect(mint).toHaveBeenCalledTimes(1);
  });

  it("mints again after forget, and after a failed mint", async () => {
    const { cache, mint } = setup();
    await cache.get(1n);
    cache.forget(1n);
    expect(await cache.get(1n)).toBe("ghs_token2");

    mint.mockRejectedValueOnce(new Error("GitHub down"));
    cache.forget(1n);
    await expect(cache.get(1n)).rejects.toThrow("GitHub down");
    expect(await cache.get(1n)).toBe("ghs_token3");
  });
});
