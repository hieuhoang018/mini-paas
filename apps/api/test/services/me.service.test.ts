import { describe, expect, it } from "vitest";
import { UnauthorizedError } from "../../src/errors/unauthorized.error.js";
import type { UserWithIdentities } from "../../src/repositories/user.repository.js";
import { createMeService } from "../../src/services/me.service.js";

const limits = { projectsPerUser: 5, appsPerProject: 10 };
const viewer = { id: "u1", email: null, displayName: "Octo", role: "DEVELOPER" as const };

describe("me service", () => {
  it("returns the signed-in user with identities", async () => {
    const user = { ...viewer, identities: [] } as unknown as UserWithIdentities;
    const me = createMeService({ users: { findById: async () => user }, limits });
    expect(await me.me(viewer)).toBe(user);
  });

  it("exposes the per-user limits", () => {
    expect(createMeService({ users: { findById: async () => null }, limits }).limits).toEqual(
      limits,
    );
  });

  it("answers 401 when the user no longer exists", async () => {
    const me = createMeService({ users: { findById: async () => null }, limits });
    await expect(me.me(viewer)).rejects.toBeInstanceOf(UnauthorizedError);
  });
});
