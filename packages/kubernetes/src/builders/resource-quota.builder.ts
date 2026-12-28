import type { V1ResourceQuota } from "@kubernetes/client-node";
import { DEFAULT_PROJECT_QUOTA, RESOURCE_QUOTA_NAME } from "../constants/quota.js";
import type { BuildOptions } from "../types/app-spec.types.js";
import { projectLabels } from "../utils/labels.js";
import { cpuQuantity, memoryQuantity } from "../utils/quantities.js";

/**
 * Caps what the project's apps reserve together. Requests and limits get the same caps
 * because MiniPaaS sets requests equal to limits. Kubernetes refuses pods past the cap.
 */
export function buildResourceQuota(
  namespace: string,
  projectId: string,
  options: BuildOptions = {},
): V1ResourceQuota {
  const quota = options.quota ?? DEFAULT_PROJECT_QUOTA;
  const cpu = cpuQuantity(quota.cpuMillicores);
  const memory = memoryQuantity(quota.memoryMiB);
  return {
    apiVersion: "v1",
    kind: "ResourceQuota",
    metadata: { name: RESOURCE_QUOTA_NAME, namespace, labels: projectLabels(projectId) },
    spec: {
      hard: {
        pods: String(quota.pods),
        "requests.cpu": cpu,
        "limits.cpu": cpu,
        "requests.memory": memory,
        "limits.memory": memory,
      },
    },
  };
}
