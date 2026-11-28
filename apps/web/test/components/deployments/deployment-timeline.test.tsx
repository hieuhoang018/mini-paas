import { describe, expect, it } from "vitest";
import { timelineSteps } from "../../../src/components/deployments/deployment-timeline";
import { makeDeployment } from "../../helpers/fixtures";

const states = (d: Parameters<typeof timelineSteps>[0]) =>
  timelineSteps(d).map((s) => `${s.label}:${s.state}`);

describe("timelineSteps", () => {
  it("follows the deployment through its states", () => {
    expect(states(makeDeployment({ status: "QUEUED", startedAt: null, finishedAt: null }))).toEqual(
      ["Queued:current", "Applying:todo", "Ready:todo"],
    );
    expect(states(makeDeployment({ status: "APPLYING", finishedAt: null }))).toEqual([
      "Queued:done",
      "Applying:current",
      "Ready:todo",
    ]);
    expect(states(makeDeployment())).toEqual(["Queued:done", "Applying:done", "Ready:done"]);
    expect(states(makeDeployment({ status: "FAILED" }))).toEqual([
      "Queued:done",
      "Applying:done",
      "Failed:failed",
    ]);
  });
});
