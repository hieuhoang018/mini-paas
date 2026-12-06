import { describe, expect, it } from "vitest";
import { isPinnedTo } from "../../src/utils/pinned-image.js";

const REPO = "ghcr.io/octo/hello";
const DIGEST = `sha256:${"a".repeat(64)}`;

describe("isPinnedTo", () => {
  it("accepts the repository pinned to a digest", () => {
    expect(isPinnedTo(REPO, `${REPO}@${DIGEST}`)).toBe(true);
  });

  it.each([
    REPO,
    `${REPO}:latest`,
    `${REPO}:main@${DIGEST}`,
    `${REPO}-evil@${DIGEST}`,
    `${REPO}/sub@${DIGEST}`,
    `ghcr.io/octo/other@${DIGEST}`,
    `${REPO}@sha256:${"a".repeat(63)}`,
  ])("rejects %j", (image) => {
    expect(isPinnedTo(REPO, image)).toBe(false);
  });
});
