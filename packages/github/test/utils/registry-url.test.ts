import { describe, expect, it } from "vitest";
import { parseRegistryUrl, repositoryOnRegistry } from "../../src/utils/registry-url.js";

describe("parseRegistryUrl", () => {
  it("defaults to GHCR and returns the origin", () => {
    expect(parseRegistryUrl(undefined)).toBe("https://ghcr.io");
    expect(parseRegistryUrl("  ")).toBe("https://ghcr.io");
    expect(parseRegistryUrl("http://127.0.0.1:5000/")).toBe("http://127.0.0.1:5000");
  });

  it.each(["ghcr.io", "ftp://ghcr.io", "https://ghcr.io/v2", "https://ghcr.io/?x=1"])(
    "rejects %j",
    (value) => {
      expect(() => parseRegistryUrl(value)).toThrow(/REGISTRY_URL/);
    },
  );
});

describe("repositoryOnRegistry", () => {
  it("strips the registry host", () => {
    expect(repositoryOnRegistry("ghcr.io/octo/app", "ghcr.io")).toBe("octo/app");
    expect(repositoryOnRegistry("127.0.0.1:5000/octo/app", "127.0.0.1:5000")).toBe("octo/app");
  });

  it.each([
    ["docker.io/octo/app", "ghcr.io"],
    ["ghcr.io.evil/octo/app", "ghcr.io"],
    ["ghcr.io/", "ghcr.io"],
    ["ghcr.io", "ghcr.io"],
  ])("returns null for %j on %j", (image, host) => {
    expect(repositoryOnRegistry(image, host)).toBeNull();
  });
});
