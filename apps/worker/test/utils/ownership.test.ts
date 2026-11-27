import { LABEL_APPLICATION_ID, LABEL_MANAGED_BY, LABEL_PROJECT_ID } from "@minipaas/kubernetes";
import { describe, expect, it } from "vitest";
import { isOwnedObject } from "../../src/utils/ownership.js";

const desired = {
  [LABEL_MANAGED_BY]: "minipaas",
  [LABEL_PROJECT_ID]: "p1",
  [LABEL_APPLICATION_ID]: "a1",
};

describe("isOwnedObject", () => {
  it("accepts an object MiniPaaS created for the same project and app", () => {
    expect(isOwnedObject({ ...desired }, desired)).toBe(true);
  });

  it("rejects an object without the managed-by label", () => {
    expect(isOwnedObject({ [LABEL_PROJECT_ID]: "p1" }, desired)).toBe(false);
    expect(isOwnedObject(undefined, desired)).toBe(false);
  });

  it("rejects a MiniPaaS object that belongs to another app", () => {
    expect(isOwnedObject({ ...desired, [LABEL_APPLICATION_ID]: "a2" }, desired)).toBe(false);
  });

  it("checks only the project for namespaces (no app label)", () => {
    const ns = { [LABEL_MANAGED_BY]: "minipaas", [LABEL_PROJECT_ID]: "p1" };
    expect(isOwnedObject(ns, ns)).toBe(true);
    expect(isOwnedObject({ ...ns, [LABEL_PROJECT_ID]: "p2" }, ns)).toBe(false);
  });
});
