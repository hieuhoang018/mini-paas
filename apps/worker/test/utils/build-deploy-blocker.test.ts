import { describe, expect, it } from "vitest";
import { buildDeployBlocker } from "../../src/utils/build-deploy-blocker.js";
import { makeBuildContext } from "../helpers/fixtures.js";

describe("buildDeployBlocker", () => {
  it("lets a fresh successful build of a GitHub app deploy", () => {
    expect(buildDeployBlocker(makeBuildContext())).toBeNull();
    expect(buildDeployBlocker(makeBuildContext({ applicationStatus: "FAILED" }))).toBeNull();
  });

  it("treats a build that was deployed or recorded as not deployed as done", () => {
    expect(buildDeployBlocker(makeBuildContext({ deploymentId: "d1" }))).toEqual({ kind: "done" });
    expect(buildDeployBlocker(makeBuildContext({ deployErrorCode: "IMAGE_NOT_FOUND" }))).toEqual({
      kind: "done",
    });
  });

  it("skips apps being deleted, image apps, and builds that didn't succeed", () => {
    expect(buildDeployBlocker(makeBuildContext({ applicationStatus: "DELETING" }))).toEqual({
      kind: "skip",
      reason: "app_deleting",
    });
    expect(buildDeployBlocker(makeBuildContext({ sourceType: "IMAGE" }))).toEqual({
      kind: "skip",
      reason: "not_github",
    });
    for (const status of ["QUEUED", "IN_PROGRESS", "FAILED", "CANCELLED"] as const) {
      expect(buildDeployBlocker(makeBuildContext({ status }))).toEqual({
        kind: "skip",
        reason: "not_succeeded",
      });
    }
  });

  it("records a build as superseded once a newer one was deployed", () => {
    expect(buildDeployBlocker(makeBuildContext({ newerBuildDeployed: true }))).toEqual({
      kind: "not_deployed",
      code: "SUPERSEDED",
    });
  });

  it("checks deletion before anything that would record an outcome", () => {
    const ctx = makeBuildContext({ applicationStatus: "DELETING", newerBuildDeployed: true });
    expect(buildDeployBlocker(ctx)).toMatchObject({ kind: "skip" });
  });
});
