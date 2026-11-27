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
    });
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
