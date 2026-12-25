import type { V1NetworkPolicy } from "@kubernetes/client-node";
import {
  DEFAULT_INGRESS_NAMESPACE,
  DEFAULT_INGRESS_POD_LABELS,
  NETWORK_POLICY_NAME,
} from "../constants/defaults.js";
import type { BuildOptions } from "../types/app-spec.types.js";
import { projectLabels } from "../utils/labels.js";

/**
 * Inbound traffic to a project namespace: only from pods in the same project and from the
 * ingress controller. Other projects are blocked. Egress stays open (owner decision 2026-12-25).
 * Kubelet probes come from the node and are not affected.
 */
export function buildNetworkPolicy(
  namespace: string,
  projectId: string,
  options: BuildOptions = {},
): V1NetworkPolicy {
  const ingressNamespace = options.ingressNamespace ?? DEFAULT_INGRESS_NAMESPACE;
  const ingressPodLabels = options.ingressPodLabels ?? DEFAULT_INGRESS_POD_LABELS;
  return {
    apiVersion: "networking.k8s.io/v1",
    kind: "NetworkPolicy",
    metadata: { name: NETWORK_POLICY_NAME, namespace, labels: projectLabels(projectId) },
    spec: {
      podSelector: {},
      policyTypes: ["Ingress"],
      ingress: [
        {
          // client-node's name for `from`; its serializer writes `from` on the wire.
          _from: [
            { podSelector: {} },
            {
              namespaceSelector: {
                matchLabels: { "kubernetes.io/metadata.name": ingressNamespace },
              },
              podSelector: { matchLabels: { ...ingressPodLabels } },
            },
          ],
        },
      ],
    },
  };
}
