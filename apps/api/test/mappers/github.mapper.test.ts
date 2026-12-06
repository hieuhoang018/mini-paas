import { describe, expect, it } from "vitest";
import { toGithubInstallationDto, toGithubRepositoryDto } from "../../src/mappers/github.mapper.js";
import { HELLO_REPO, makeInstallation } from "../helpers/fake-github.js";

describe("GitHub mappers", () => {
  it("turns bigint ids into strings and hides the owner and removal fields", () => {
    const dto = toGithubInstallationDto(
      makeInstallation({ githubInstallationId: 9_007_199_254_740_993n, suspendedAt: new Date() }),
    );
    expect(dto).toEqual({
      id: "0190a000-0000-7000-8000-0000000000f1",
      githubInstallationId: "9007199254740993",
      accountLogin: "octo",
      accountType: "User",
      suspended: true,
      createdAt: "2026-12-02T10:00:00.000Z",
    });
    expect(JSON.parse(JSON.stringify(dto))).toEqual(dto);
  });

  it("maps a repository", () => {
    expect(toGithubRepositoryDto(HELLO_REPO)).toEqual({
      id: "812345678",
      fullName: "Octo/Hello",
      defaultBranch: "main",
      private: false,
    });
  });
});
