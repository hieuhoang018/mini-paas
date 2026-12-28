import { describe, expect, it } from "vitest";
import { canChangeProject, notOwnerReason, signInHandle } from "../../../src/lib/format/access";

const me = {
  id: "u1",
  name: "Ada",
  email: null,
  role: "ADMIN" as const,
  githubLogin: "ada",
  authMode: "github" as const,
  limits: { projectsPerUser: 5, appsPerProject: 10 },
};

describe("access", () => {
  it("lets only the owner change a project, and defers to the API when unknown", () => {
    expect(canChangeProject({ ownerId: "u1" }, me)).toBe(true);
    expect(canChangeProject({ ownerId: "u2" }, me)).toBe(false);
    expect(canChangeProject({ ownerId: "u2" }, null)).toBe(true);
    expect(notOwnerReason({ ownerId: "u1" }, me)).toBeUndefined();
    expect(notOwnerReason({ ownerId: "u2" }, me)).toBe("Only the project owner can do this.");
  });

  it("formats sign-in handles", () => {
    expect(signInHandle("ada")).toBe("@ada");
    expect(signInHandle(null)).toBe("Local admin");
  });
});
