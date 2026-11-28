import {
  AppsV1Api,
  CoreV1Api,
  type KubeConfig,
  type KubernetesObject,
  KubernetesObjectApi,
  PatchStrategy,
} from "@kubernetes/client-node";
import { LABEL_APPLICATION_ID } from "@minipaas/kubernetes";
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
    async apply(resources) {
      // The namespace must exist before namespaced objects can be applied.
      await applyOne(resources.namespace);
      for (const obj of [resources.deployment, resources.service, resources.ingress]) {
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
  };
}
