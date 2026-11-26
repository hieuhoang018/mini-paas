import type { V1Ingress } from "@kubernetes/client-node";
import { DEFAULT_INGRESS_CLASS, PORT_NAME } from "../constants/defaults.js";
import type { AppWorkloadSpec, BuildOptions } from "../types/app-spec.types.js";
import { appLabels } from "../utils/labels.js";
import { workloadName } from "../utils/names.js";

export function buildIngress(spec: AppWorkloadSpec, options: BuildOptions = {}): V1Ingress {
  const name = workloadName(spec.applicationId);
  return {
    apiVersion: "networking.k8s.io/v1",
    kind: "Ingress",
    metadata: { name, namespace: spec.namespace, labels: appLabels(spec) },
    spec: {
      ingressClassName: options.ingressClassName ?? DEFAULT_INGRESS_CLASS,
      rules: [
        {
          host: spec.hostname,
          http: {
            paths: [
              {
                path: "/",
                pathType: "Prefix",
                backend: { service: { name, port: { name: PORT_NAME } } },
              },
            ],
          },
        },
      ],
    },
  };
}
