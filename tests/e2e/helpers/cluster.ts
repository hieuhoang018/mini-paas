import {
  AppsV1Api,
  CoreV1Api,
  NetworkingV1Api,
  type V1LimitRange,
  type V1NetworkPolicy,
  type V1PodSpec,
  type V1ResourceQuota,
} from "@kubernetes/client-node";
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

/** The NetworkPolicies in a namespace, as the API server stored them. */
export async function networkPolicies(namespace: string): Promise<V1NetworkPolicy[]> {
  const kc = loadKubeConfig(E2E.kubeContext);
  const list = await kc.makeApiClient(NetworkingV1Api).listNamespacedNetworkPolicy({ namespace });
  return list.items;
}

/** The namespace's ResourceQuotas and LimitRanges, as the API server stored them. */
export async function quotaObjects(
  namespace: string,
): Promise<{ quotas: V1ResourceQuota[]; limitRanges: V1LimitRange[] }> {
  const [quotas, limitRanges] = await Promise.all([
    coreApi().listNamespacedResourceQuota({ namespace }),
    coreApi().listNamespacedLimitRange({ namespace }),
  ]);
  return { quotas: quotas.items, limitRanges: limitRanges.items };
}

/** Pod specs Pod Security Admission's `baseline` level must refuse. */
export type UnsafePodKind = "privileged" | "hostNetwork" | "hostPath";

const IMAGE = "nginx:1.29-alpine";
const UNSAFE_SPECS: Record<UnsafePodKind, V1PodSpec> = {
  privileged: {
    containers: [{ name: "app", image: IMAGE, securityContext: { privileged: true } }],
  },
  hostNetwork: { hostNetwork: true, containers: [{ name: "app", image: IMAGE }] },
  hostPath: {
    containers: [
      { name: "app", image: IMAGE, volumeMounts: [{ name: "host", mountPath: "/host" }] },
    ],
    volumes: [{ name: "host", hostPath: { path: "/" } }],
  },
};

/**
 * Asks the API server to admit an unsafe pod as a server-side dry run, so nothing is ever
 * created. Returns the HTTP status (403 when Pod Security Admission rejects it) and message.
 */
export async function dryRunUnsafePod(
  namespace: string,
  kind: UnsafePodKind,
): Promise<{ status: number; message: string }> {
  try {
    await coreApi().createNamespacedPod({
      namespace,
      dryRun: "All",
      body: {
        metadata: {
          name: `e2e-${kind.toLowerCase()}`,
          labels: { [LABEL_MANAGED_BY]: MANAGED_BY_VALUE },
        },
        spec: UNSAFE_SPECS[kind],
      },
    });
    return { status: 201, message: "" };
  } catch (err) {
    return { status: httpStatusCode(err) ?? 0, message: String((err as Error).message ?? err) };
  }
}

/** An app's variables Secret, decoded. Test-only: lets the e2e check what the pod receives. */
export async function envSecretValues(
  namespace: string,
  name: string,
): Promise<Record<string, string>> {
  const secret = await coreApi().readNamespacedSecret({ name, namespace });
  return Object.fromEntries(
    Object.entries(secret.data ?? {}).map(([k, v]) => [k, Buffer.from(v, "base64").toString()]),
  );
}

/** Names of the Secrets a Deployment's containers load with `envFrom`. */
export async function deploymentEnvFrom(namespace: string, name: string): Promise<string[]> {
  const kc = loadKubeConfig(E2E.kubeContext);
  const deployment = await kc
    .makeApiClient(AppsV1Api)
    .readNamespacedDeployment({ name, namespace });
  return (deployment.spec?.template.spec?.containers ?? []).flatMap((c) =>
    (c.envFrom ?? []).map((source) => source.secretRef?.name ?? ""),
  );
}
