import type { V1Namespace } from "@kubernetes/client-node";
import {
  POD_SECURITY_AUDIT,
  POD_SECURITY_ENFORCE,
  POD_SECURITY_WARN,
} from "../constants/defaults.js";
import { projectLabels } from "../utils/labels.js";

export function buildNamespace(name: string, projectId: string): V1Namespace {
  return {
    apiVersion: "v1",
    kind: "Namespace",
    metadata: {
      name,
      labels: {
        ...projectLabels(projectId),
        "pod-security.kubernetes.io/enforce": POD_SECURITY_ENFORCE,
        "pod-security.kubernetes.io/warn": POD_SECURITY_WARN,
        "pod-security.kubernetes.io/audit": POD_SECURITY_AUDIT,
      },
    },
  };
}
