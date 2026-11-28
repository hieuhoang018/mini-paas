import { CoreV1Api } from "@kubernetes/client-node";
import { LABEL_MANAGED_BY, LABEL_PROJECT_ID, MANAGED_BY_VALUE } from "@minipaas/kubernetes";
import { loadKubeConfig } from "@minipaas/kubernetes/client";
import { E2E } from "./e2e-env.js";

export function coreApi(): CoreV1Api {
  return loadKubeConfig(E2E.kubeContext).makeApiClient(CoreV1Api);
}

/**
 * Deletes the namespace the test's project created, only after checking MiniPaaS manages it
 * and it belongs to that project. Never deletes anything else.
 */
export async function deleteProjectNamespace(namespace: string, projectId: string): Promise<void> {
  const core = coreApi();
  let labels: Record<string, string> | undefined;
  try {
    labels = (await core.readNamespace({ name: namespace })).metadata?.labels;
  } catch {
    return; // Already gone (or never created).
  }
  if (labels?.[LABEL_MANAGED_BY] !== MANAGED_BY_VALUE || labels[LABEL_PROJECT_ID] !== projectId) {
    throw new Error(`Refusing to delete namespace ${namespace}: not owned by project ${projectId}`);
  }
  await core.deleteNamespace({ name: namespace });
}
