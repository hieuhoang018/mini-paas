import { describe, expect, it } from "vitest";
import { assertAdmin, assertOwner, projectScope } from "../../src/utils/access.js";
import { ADMIN, ALICE, BOB } from "../helpers/fixtures.js";

describe("access rules", () => {
  it("scopes developers to their projects and lets admins see all", () => {
    expect(projectScope(ALICE)).toEqual({ ownerId: ALICE.id });
    expect(projectScope(ADMIN)).toEqual({});
  });

  it("allows changes only by the owner, admins included", () => {
    expect(() => assertOwner(ALICE, ALICE.id)).not.toThrow();
    expect(() => assertOwner(ADMIN, ALICE.id)).toThrow(
      expect.objectContaining({ code: "NOT_OWNER", statusCode: 403 }),
    );
  });

  it("guards admin-only actions", () => {
    expect(() => assertAdmin(ADMIN)).not.toThrow();
    expect(() => assertAdmin(BOB)).toThrow(expect.objectContaining({ code: "ADMIN_ONLY" }));
  });
});
