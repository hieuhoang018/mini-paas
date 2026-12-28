import type { V1Deployment, V1Pod } from "@kubernetes/client-node";
import { ANNOTATION_DEPLOYMENT_ID } from "@minipaas/kubernetes";
import { describe, expect, it } from "vitest";
import {
  toDeploymentObservation,
  toPodObservation,
} from "../../src/mappers/rollout-observation.mapper.js";

describe("rollout observation mapper", () => {
  it("maps Deployment status with zero defaults for missing fields", () => {
    const deployment: V1Deployment = {
      metadata: { generation: 3 },
      spec: { replicas: 1, selector: {}, template: {} },
      status: {
        observedGeneration: 3,
        replicas: 1,
        updatedReplicas: 1,
        conditions: [{ type: "Available", status: "True", reason: "MinimumReplicasAvailable" }],
      },
    };
    expect(toDeploymentObservation(deployment)).toEqual({
      generation: 3,
      observedGeneration: 3,
      desiredReplicas: 1,
      replicas: 1,
      updatedReplicas: 1,
      readyReplicas: 0,
      availableReplicas: 0,
      conditions: [{ type: "Available", status: "True", reason: "MinimumReplicasAvailable" }],
      quotaExceeded: false,
    });
  });

  it("flags pods refused by the namespace quota, without keeping the message", () => {
    const deployment: V1Deployment = {
      status: {
        conditions: [
          {
            type: "ReplicaFailure",
            status: "True",
            reason: "FailedCreate",
            message: 'pods "app-x" is forbidden: exceeded quota: minipaas-quota, requested: ...',
          },
        ],
      },
    };
    const obs = toDeploymentObservation(deployment);
    expect(obs.quotaExceeded).toBe(true);
    expect(JSON.stringify(obs)).not.toContain("forbidden");
  });

  it("doesn't flag other pod creation failures as quota", () => {
    const deployment: V1Deployment = {
      status: {
        conditions: [
          {
            type: "ReplicaFailure",
            status: "True",
            reason: "FailedCreate",
            message: "violates PodSecurity",
          },
        ],
      },
    };
    expect(toDeploymentObservation(deployment).quotaExceeded).toBe(false);
  });

  it("collects waiting reasons, the deployment annotation, and unschedulable state", () => {
    const pod: V1Pod = {
      metadata: { name: "p1", annotations: { [ANNOTATION_DEPLOYMENT_ID]: "d1" } },
      status: {
        conditions: [{ type: "PodScheduled", status: "False", reason: "Unschedulable" }],
        containerStatuses: [
          {
            name: "app",
            image: "x",
            imageID: "",
            ready: false,
            restartCount: 0,
            state: { waiting: { reason: "ImagePullBackOff" } },
          },
        ],
      },
    };
    expect(toPodObservation(pod)).toEqual({
      name: "p1",
      deploymentId: "d1",
      waitingReasons: ["ImagePullBackOff"],
      unschedulable: true,
    });
  });
});
