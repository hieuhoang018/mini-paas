import { describe, expect, it } from "vitest";
import { UnauthorizedError } from "../../src/errors/unauthorized.error.js";
import type { UserWithIdentities } from "../../src/repositories/user.repository.js";
import { createMeService } from "../../src/services/me.service.js";

const viewer = { id: "u1", email: null, displayName: "Octo", role: "DEVELOPER" as const };

describe("me service", () => {
  it("returns the signed-in user with identities", async () => {
    const user = { ...viewer, identities: [] } as unknown as UserWithIdentities;
    const me = createMeService({ users: { findById: async () => user } });
    expect(await me.me(viewer)).toBe(user);
  });

  it("answers 401 when the user no longer exists", async () => {
    const me = createMeService({ users: { findById: async () => null } });
    await expect(me.me(viewer)).rejects.toBeInstanceOf(UnauthorizedError);
  });
});
