import { describe, expect, it } from "vitest";
import {
  ghcrRepository,
  imageAtDigest,
  isBranchName,
  isGithubLogin,
  isCommitSha,
  isDigest,
  isRepositoryFullName,
} from "../../src/utils/names.js";

describe("names", () => {
  it("lowercases GitHub names into GHCR repositories", () => {
    expect(ghcrRepository("Octo-Org/My.App_1")).toBe("octo-org/my.app_1");
    expect(ghcrRepository("octo/hello")).toBe("octo/hello");
  });

  it.each([
    "octo",
    "octo/",
    "/hello",
    "octo/hello/extra",
    "-octo/hello",
    "octo/hello..x",
    "octo/.hello",
  ])("rejects %j as a GHCR repository", (name) => {
    expect(ghcrRepository(name)).toBeNull();
  });

  it("validates full names, digests, and commit shas", () => {
    expect(isRepositoryFullName("octo/hello")).toBe(true);
    expect(isRepositoryFullName("octo/.github")).toBe(true);
    expect(isRepositoryFullName("octo/..")).toBe(false);
    expect(isRepositoryFullName("octo/.")).toBe(false);
    expect(isRepositoryFullName("octo/../x")).toBe(false);
    expect(isRepositoryFullName("octo hello/x")).toBe(false);
    expect(isDigest(`sha256:${"0".repeat(64)}`)).toBe(true);
    expect(isDigest(`sha256:${"0".repeat(63)}`)).toBe(false);
    expect(isCommitSha("a".repeat(40))).toBe(true);
    expect(isCommitSha("A".repeat(40))).toBe(false);
  });

  it.each(["main", "release/1.0", "feat/x-y_z", "v1.2", "a@b"])("accepts branch %j", (name) => {
    expect(isBranchName(name)).toBe(true);
  });

  it.each([
    "",
    ".",
    "..",
    "a..b",
    ".hidden",
    "feat/.x",
    "x.lock",
    "/main",
    "main/",
    "a//b",
    "with space",
    "a~1",
    "a^",
    "a:b",
    "a?",
    "a*",
    "a[b",
    "a\\b",
    "a@{1}",
    "@",
    "end.",
    "x".repeat(256),
  ])("rejects branch %j", (name) => {
    expect(isBranchName(name)).toBe(false);
  });

  it("builds an image reference pinned to a digest", () => {
    expect(imageAtDigest("ghcr.io", "octo/hello", "sha256:abc")).toBe(
      "ghcr.io/octo/hello@sha256:abc",
    );
  });
});

describe("isGithubLogin", () => {
  it.each(["octocat", "a", "A-b-9", "old-", "a--b", "x".repeat(39)])("accepts %s", (login) => {
    expect(isGithubLogin(login)).toBe(true);
  });
  it.each(["", "-a", "a_b", "a.b", "x".repeat(40), "a/b", "a b"])("rejects %j", (login) => {
    expect(isGithubLogin(login)).toBe(false);
  });
});
