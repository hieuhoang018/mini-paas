import type { V1Deployment } from "@kubernetes/client-node";
import {
  ADDED_CAPABILITIES,
  CONTAINER_NAME,
  PORT_NAME,
  PROGRESS_DEADLINE_SECONDS,
  REVISION_HISTORY_LIMIT,
} from "../constants/defaults.js";
import { ANNOTATION_DEPLOYMENT_ID } from "../constants/labels.js";
import type { AppWorkloadSpec } from "../types/app-spec.types.js";
import { appLabels, selectorLabels } from "../utils/labels.js";
import { envSecretName, workloadName } from "../utils/names.js";
import { cpuQuantity, memoryQuantity } from "../utils/quantities.js";
import { buildLivenessProbe, buildReadinessProbe } from "./probe.builder.js";

export function buildDeployment(spec: AppWorkloadSpec): V1Deployment {
  const labels = appLabels(spec);
  const annotations = { [ANNOTATION_DEPLOYMENT_ID]: spec.deploymentId };
  // Requests == limits: each app reserves exactly what it may use (Guaranteed QoS).
  const resources = {
    cpu: cpuQuantity(spec.cpuMillicores),
    memory: memoryQuantity(spec.memoryMiB),
  };

  return {
    apiVersion: "apps/v1",
    kind: "Deployment",
    metadata: {
      name: workloadName(spec.applicationId),
      namespace: spec.namespace,
      labels,
      annotations,
    },
    spec: {
      replicas: spec.replicas,
      progressDeadlineSeconds: PROGRESS_DEADLINE_SECONDS,
      revisionHistoryLimit: REVISION_HISTORY_LIMIT,
      // Keep the old pod serving until the new one is ready, so a failed update
      // never takes down a working revision.
      strategy: { type: "RollingUpdate", rollingUpdate: { maxUnavailable: 0, maxSurge: 1 } },
      selector: { matchLabels: selectorLabels(spec.applicationId) },
      template: {
        // The deployment-id annotation also forces a new rollout on every redeploy.
        metadata: { labels, annotations },
        spec: {
          automountServiceAccountToken: false,
          enableServiceLinks: false,
          securityContext: { seccompProfile: { type: "RuntimeDefault" } },
          containers: [
            {
              name: CONTAINER_NAME,
              image: spec.image,
              ports: [{ name: PORT_NAME, containerPort: spec.containerPort }],
              // Every variable, plain or secret, comes from the app's Secret.
              envFrom: [{ secretRef: { name: envSecretName(spec.applicationId) } }],
              securityContext: {
                allowPrivilegeEscalation: false,
                capabilities: { drop: ["ALL"], add: [...ADDED_CAPABILITIES] },
              },
              resources: { requests: resources, limits: resources },
              readinessProbe: buildReadinessProbe(spec.healthCheckPath),
              livenessProbe: buildLivenessProbe(spec.healthCheckPath),
            },
          ],
        },
      },
    },
  };
}
