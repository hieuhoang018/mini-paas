import { describe, expect, it } from "vitest";
import { commitTitle } from "../../src/utils/commit-title.js";
import { parseGithubId } from "../../src/utils/ids.js";
import { installUrl } from "../../src/utils/install-url.js";

describe("commitTitle", () => {
  it("takes the first line, trimmed", () => {
    expect(commitTitle("  Fix login  \r\n\r\nDetails")).toBe("Fix login");
  });

  it("cuts long titles to 200 characters", () => {
    const title = commitTitle("x".repeat(300));
    expect(title).toHaveLength(200);
    expect(title?.endsWith("…")).toBe(true);
  });

  it.each([null, undefined, "", "   \nbody"])("returns null for %j", (message) => {
    expect(commitTitle(message)).toBeNull();
  });
});

describe("parseGithubId", () => {
  it("parses positive int64 strings", () => {
    expect(parseGithubId("51234567")).toBe(51_234_567n);
    expect(parseGithubId("9223372036854775807")).toBe(9_223_372_036_854_775_807n);
  });

  it.each([null, undefined, "", "0", "-1", "01", "1e9", "12a", "9223372036854775808"])(
    "rejects %j",
    (value) => {
      expect(parseGithubId(value)).toBeNull();
    },
  );
});

describe("installUrl", () => {
  it("points at the App's install page with an encoded state", () => {
    expect(installUrl("minipaas-local", "a b&c")).toBe(
      "https://github.com/apps/minipaas-local/installations/new?state=a+b%26c",
    );
  });
});
