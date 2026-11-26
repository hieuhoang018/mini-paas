import type { V1Service } from "@kubernetes/client-node";
import { PORT_NAME, SERVICE_PORT } from "../constants/defaults.js";
import type { AppWorkloadSpec } from "../types/app-spec.types.js";
import { appLabels, selectorLabels } from "../utils/labels.js";
import { workloadName } from "../utils/names.js";

export function buildService(spec: AppWorkloadSpec): V1Service {
  return {
    apiVersion: "v1",
    kind: "Service",
    metadata: {
      name: workloadName(spec.applicationId),
      namespace: spec.namespace,
      labels: appLabels(spec),
    },
    spec: {
      type: "ClusterIP",
      selector: selectorLabels(spec.applicationId),
      ports: [{ name: PORT_NAME, port: SERVICE_PORT, targetPort: PORT_NAME }],
    },
  };
}
