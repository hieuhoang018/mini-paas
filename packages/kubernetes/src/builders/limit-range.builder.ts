import type { V1LimitRange } from "@kubernetes/client-node";
import { LIMITS } from "../constants/limits.js";
import { DEFAULT_CONTAINER_RESOURCES, LIMIT_RANGE_NAME } from "../constants/quota.js";
import { projectLabels } from "../utils/labels.js";
import { cpuQuantity, memoryQuantity } from "../utils/quantities.js";

const resources = (cpuMillicores: number, memoryMiB: number) => ({
  cpu: cpuQuantity(cpuMillicores),
  memory: memoryQuantity(memoryMiB),
});

/**
 * Per-container bounds in a project namespace: the same range the API accepts, and defaults
 * for any container that doesn't set its own (so the ResourceQuota never blocks it for that).
 */
export function buildLimitRange(namespace: string, projectId: string): V1LimitRange {
  const fallback = resources(
    DEFAULT_CONTAINER_RESOURCES.cpuMillicores,
    DEFAULT_CONTAINER_RESOURCES.memoryMiB,
  );
  return {
    apiVersion: "v1",
    kind: "LimitRange",
    metadata: { name: LIMIT_RANGE_NAME, namespace, labels: projectLabels(projectId) },
    spec: {
      limits: [
        {
          type: "Container",
          min: resources(LIMITS.cpuMillicores.min, LIMITS.memoryMiB.min),
          max: resources(LIMITS.cpuMillicores.max, LIMITS.memoryMiB.max),
          _default: fallback,
          defaultRequest: fallback,
        },
      ],
    },
  };
}
