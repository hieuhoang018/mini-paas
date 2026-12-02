import { describe, expect, it } from "vitest";
import { parseBearerChallenge } from "../../src/registry/bearer-challenge.js";

describe("parseBearerChallenge", () => {
  it("parses GHCR's challenge", () => {
    expect(
      parseBearerChallenge(
        'Bearer realm="https://ghcr.io/token",service="ghcr.io",scope="repository:octo/hello:pull"',
      ),
    ).toEqual({
      realm: "https://ghcr.io/token",
      service: "ghcr.io",
      scope: "repository:octo/hello:pull",
    });
  });

  it("allows a realm alone and ignores parameter case", () => {
    expect(parseBearerChallenge('bearer Realm="https://auth.example/token"')).toEqual({
      realm: "https://auth.example/token",
      service: null,
      scope: null,
    });
  });

  it.each([null, "", 'Basic realm="registry"', 'Bearer service="x"'])("rejects %j", (header) => {
    expect(parseBearerChallenge(header)).toBeNull();
  });
});
