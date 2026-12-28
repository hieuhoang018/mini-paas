import {
  AppsV1Api,
  CoreV1Api,
  type KubeConfig,
  type KubernetesObject,
  KubernetesObjectApi,
  PatchStrategy,
  VersionApi,
} from "@kubernetes/client-node";
import {
  LABEL_APPLICATION_ID,
  LABEL_MANAGED_BY,
  LABEL_PROJECT_ID,
  MANAGED_BY_VALUE,
  envSecretName,
  workloadName,
} from "@minipaas/kubernetes";
import { FIELD_MANAGER } from "../../constants/defaults.js";
import { KubernetesApplyError } from "../../errors/kubernetes-apply.error.js";
import { OwnershipConflictError } from "../../errors/ownership-conflict.error.js";
import {
  toDeploymentObservation,
  toPodObservation,
} from "../../mappers/rollout-observation.mapper.js";
import type { KubernetesGateway } from "../../types/kubernetes.types.js";
import { httpStatusCode } from "@minipaas/kubernetes/client";
import { isOwnedObject } from "../../utils/ownership.js";

/** KubernetesGateway backed by @kubernetes/client-node and server-side apply. */
export function createKubernetesGateway(kc: KubeConfig): KubernetesGateway {
  const objects = KubernetesObjectApi.makeApiClient(kc);
  const apps = kc.makeApiClient(AppsV1Api);
  const core = kc.makeApiClient(CoreV1Api);
  const version = kc.makeApiClient(VersionApi);

  async function readIfExists(obj: KubernetesObject): Promise<KubernetesObject | null> {
    try {
      return await objects.read({
        apiVersion: obj.apiVersion!,
        kind: obj.kind!,
        metadata: { name: obj.metadata!.name!, namespace: obj.metadata?.namespace },
      });
    } catch (err) {
      if (httpStatusCode(err) === 404) return null;
      throw err;
    }
  }

  /** Deletes `target` if it exists and carries `ownerLabels`; refuses anything else. */
  async function deleteOwned(
    target: KubernetesObject,
    ownerLabels: Record<string, string>,
  ): Promise<void> {
    const kind = target.kind ?? "object";
    try {
      const existing = await readIfExists(target);
      if (!existing) return;
      if (!isOwnedObject(existing.metadata?.labels, ownerLabels)) {
        throw new OwnershipConflictError(kind, target.metadata?.name ?? "");
      }
      // Background: the object goes now; Kubernetes garbage-collects its pods afterwards.
      await objects.delete(target, undefined, undefined, undefined, undefined, "Background");
    } catch (err) {
      if (err instanceof OwnershipConflictError) throw err;
      if (httpStatusCode(err) === 404) return; // Deleted in the meantime.
      throw new KubernetesApplyError(kind, err);
    }
  }

  async function applyOne(obj: KubernetesObject): Promise<void> {
    const kind = obj.kind ?? "object";
    try {
      // Never take over an object someone else created under the same name.
      const existing = await readIfExists(obj);
      if (existing && !isOwnedObject(existing.metadata?.labels, obj.metadata?.labels)) {
        throw new OwnershipConflictError(kind, obj.metadata?.name ?? "");
      }
      await objects.patch(
        obj,
        undefined,
        undefined,
        FIELD_MANAGER,
        true,
        PatchStrategy.ServerSideApply,
      );
    } catch (err) {
      if (err instanceof OwnershipConflictError) throw err;
      throw new KubernetesApplyError(kind, err);
    }
  }

  return {
    async ping() {
      await version.getCode();
    },

    async apply(resources) {
      // The namespace must exist before namespaced objects can be applied; the NetworkPolicy,
      // quota, and limits go in before any pod starts.
      await applyOne(resources.namespace);
      const namespaced = [
        resources.networkPolicy,
        resources.resourceQuota,
        resources.limitRange,
        resources.envSecret,
        resources.deployment,
        resources.service,
        resources.ingress,
      ];
      for (const obj of namespaced) {
        await applyOne(obj);
      }
    },

    async observeRollout(namespace, name, applicationId) {
      const [deployment, pods] = await Promise.all([
        apps.readNamespacedDeployment({ name, namespace }).catch((err: unknown) => {
          if (httpStatusCode(err) === 404) return null;
          throw err;
        }),
        core.listNamespacedPod({
          namespace,
          labelSelector: `${LABEL_APPLICATION_ID}=${applicationId}`,
        }),
      ]);
      return {
        deployment: deployment ? toDeploymentObservation(deployment) : null,
        pods: pods.items.map(toPodObservation),
      };
    },

    async deleteAppResources(namespace, projectId, applicationId) {
      const name = workloadName(applicationId);
      const owner = {
        [LABEL_MANAGED_BY]: MANAGED_BY_VALUE,
        [LABEL_PROJECT_ID]: projectId,
        [LABEL_APPLICATION_ID]: applicationId,
      };
      // Ingress first, so traffic stops routing before the backends disappear.
      const targets: KubernetesObject[] = [
        { apiVersion: "networking.k8s.io/v1", kind: "Ingress", metadata: { name, namespace } },
        { apiVersion: "v1", kind: "Service", metadata: { name, namespace } },
        { apiVersion: "apps/v1", kind: "Deployment", metadata: { name, namespace } },
        {
          apiVersion: "v1",
          kind: "Secret",
          metadata: { name: envSecretName(applicationId), namespace },
        },
      ];
      for (const target of targets) await deleteOwned(target, owner);
    },

    async deleteProjectNamespace(namespace, projectId) {
      await deleteOwned(
        { apiVersion: "v1", kind: "Namespace", metadata: { name: namespace } },
        { [LABEL_MANAGED_BY]: MANAGED_BY_VALUE, [LABEL_PROJECT_ID]: projectId },
      );
    },
  };
}
