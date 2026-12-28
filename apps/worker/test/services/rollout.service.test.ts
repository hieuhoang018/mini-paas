import { describe, expect, it } from "vitest";
import { evaluateRollout } from "../../src/services/rollout.service.js";
import {
  DEPLOYMENT_ID,
  OLD_DEPLOYMENT_ID,
  makeDeploymentObs,
  makePod,
  progressingObservation,
  readyObservation,
} from "../helpers/fixtures.js";

const evaluate = (obs: Parameters<typeof evaluateRollout>[0]) =>
  evaluateRollout(obs, DEPLOYMENT_ID);
const failureCode = (obs: Parameters<typeof evaluateRollout>[0]) => {
  const verdict = evaluate(obs);
  return verdict.state === "failed" ? verdict.failure.code : verdict.state;
};

describe("evaluateRollout", () => {
  it("is ready when all replicas are updated, ready, and available", () => {
    expect(evaluate(readyObservation())).toEqual({ state: "ready" });
  });

  it("is progressing while the controller hasn't observed the new generation", () => {
    const obs = { deployment: makeDeploymentObs({ observedGeneration: 1 }), pods: [] };
    expect(evaluate(obs).state).toBe("progressing");
  });

  it("is progressing while an old pod is still running during the surge", () => {
    const obs = { deployment: makeDeploymentObs({ replicas: 2 }), pods: [] };
    expect(evaluate(obs).state).toBe("progressing");
  });

  it("is progressing when the Deployment doesn't exist yet", () => {
    expect(evaluate({ deployment: null, pods: [] }).state).toBe("progressing");
  });

  it("fails with IMAGE_PULL_FAILED on ImagePullBackOff", () => {
    expect(failureCode(progressingObservation({ waitingReasons: ["ImagePullBackOff"] }))).toBe(
      "IMAGE_PULL_FAILED",
    );
  });

  it("keeps waiting on a single ErrImagePull (could be a registry hiccup)", () => {
    expect(evaluate(progressingObservation({ waitingReasons: ["ErrImagePull"] })).state).toBe(
      "progressing",
    );
  });

  it("fails with INVALID_IMAGE on InvalidImageName", () => {
    expect(failureCode(progressingObservation({ waitingReasons: ["InvalidImageName"] }))).toBe(
      "INVALID_IMAGE",
    );
  });

  it("fails with INSUFFICIENT_RESOURCES when the pod is unschedulable", () => {
    expect(failureCode(progressingObservation({ unschedulable: true }))).toBe(
      "INSUFFICIENT_RESOURCES",
    );
  });

  it("fails with ROLLOUT_TIMEOUT when the progress deadline passes", () => {
    const obs = {
      deployment: makeDeploymentObs({
        readyReplicas: 0,
        conditions: [{ type: "Progressing", status: "False", reason: "ProgressDeadlineExceeded" }],
      }),
      pods: [makePod()],
    };
    expect(failureCode(obs)).toBe("ROLLOUT_TIMEOUT");
  });

  it("reports a crash-looping container as a hint, not a failure", () => {
    expect(evaluate(progressingObservation({ waitingReasons: ["CrashLoopBackOff"] }))).toEqual({
      state: "progressing",
      hint: "container is crashing",
      stall: "crashing",
    });
  });

  it("waits while the project quota refuses new pods", () => {
    const obs = {
      deployment: makeDeploymentObs({ readyReplicas: 0, quotaExceeded: true }),
      pods: [],
    };
    expect(evaluate(obs)).toEqual({
      state: "progressing",
      hint: "project quota is used up",
      stall: "quota",
    });
  });

  it("fails with QUOTA_EXCEEDED when the deadline passes with pods refused by the quota", () => {
    const obs = {
      deployment: makeDeploymentObs({
        readyReplicas: 0,
        quotaExceeded: true,
        conditions: [{ type: "Progressing", status: "False", reason: "ProgressDeadlineExceeded" }],
      }),
      pods: [],
    };
    expect(failureCode(obs)).toBe("QUOTA_EXCEEDED");
  });

  it("ignores failing pods from the previous revision", () => {
    const obs = {
      deployment: makeDeploymentObs(),
      pods: [
        makePod(),
        makePod({ deploymentId: OLD_DEPLOYMENT_ID, waitingReasons: ["ImagePullBackOff"] }),
      ],
    };
    expect(evaluate(obs)).toEqual({ state: "ready" });
  });
});
