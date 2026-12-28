import { describe, expect, it } from "vitest";
import { toMeDto } from "../../src/mappers/user.mapper.js";
import type { UserWithIdentities } from "../../src/repositories/user.repository.js";

const base: UserWithIdentities = {
  id: "u1",
  email: null,
  displayName: "Octo Cat",
  role: "ADMIN",
  disabledAt: null,
  createdAt: new Date("2026-12-01T00:00:00Z"),
  updatedAt: new Date("2026-12-01T00:00:00Z"),
  identities: [],
} as UserWithIdentities;

const LIMITS = { projectsPerUser: 5, appsPerProject: 10 };

describe("toMeDto", () => {
  it("adds the GitHub login and the auth mode", () => {
    const user = {
      ...base,
      identities: [{ provider: "GITHUB", providerLogin: "octocat", lastSignInAt: null }],
    } as UserWithIdentities;
    expect(toMeDto(user, "github", LIMITS)).toEqual({
      id: "u1",
      name: "Octo Cat",
      email: null,
      role: "ADMIN",
      githubLogin: "octocat",
      authMode: "github",
      limits: LIMITS,
    });
  });

  it("has no GitHub login for the dev admin", () => {
    expect(toMeDto({ ...base, email: "admin@localhost" }, "dev", LIMITS)).toMatchObject({
      githubLogin: null,
      authMode: "dev",
    });
  });
});
