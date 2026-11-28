import { CoreV1Api, NetworkingV1Api } from "@kubernetes/client-node";
import { LABEL_MANAGED_BY, LABEL_PROJECT_ID, MANAGED_BY_VALUE } from "@minipaas/kubernetes";
import { httpStatusCode, loadKubeConfig } from "@minipaas/kubernetes/client";
import { E2E } from "./e2e-env.js";

export function coreApi(): CoreV1Api {
  return loadKubeConfig(E2E.kubeContext).makeApiClient(CoreV1Api);
}

/** Names of the Services and Ingresses left in a namespace (empty if it's gone). */
export async function remainingRoutes(namespace: string): Promise<string[]> {
  const kc = loadKubeConfig(E2E.kubeContext);
  try {
    const [services, ingresses] = await Promise.all([
      kc.makeApiClient(CoreV1Api).listNamespacedService({ namespace }),
      kc.makeApiClient(NetworkingV1Api).listNamespacedIngress({ namespace }),
    ]);
    return [...services.items, ...ingresses.items].map((o) => o.metadata?.name ?? "");
  } catch (err) {
    if (httpStatusCode(err) === 404) return [];
    throw err;
  }
}

/** "Active", "Terminating", or "gone". */
export async function namespacePhase(namespace: string): Promise<string> {
  try {
    return (await coreApi().readNamespace({ name: namespace })).status?.phase ?? "Unknown";
  } catch (err) {
    if (httpStatusCode(err) === 404) return "gone";
    throw err;
  }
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
  try {
    await core.deleteNamespace({ name: namespace });
  } catch (err) {
    // Already terminating or gone (e.g. the test's own delete step succeeded).
    if (httpStatusCode(err) !== 404 && httpStatusCode(err) !== 409) throw err;
  }
}
