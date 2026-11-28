import { CoreV1Api, type KubeConfig, VersionApi } from "@kubernetes/client-node";
import { LABEL_APPLICATION_ID, LABEL_MANAGED_BY, MANAGED_BY_VALUE } from "@minipaas/kubernetes";
import { httpStatusCode } from "@minipaas/kubernetes/client";
import { toPodSummary } from "../../mappers/pod.mapper.js";
import type { ClusterReader } from "../../types/cluster.types.js";

/** ClusterReader backed by @kubernetes/client-node. Reads the version, pods, and pod logs only. */
export function createClusterReader(kc: KubeConfig): ClusterReader {
  const core = kc.makeApiClient(CoreV1Api);
  const version = kc.makeApiClient(VersionApi);

  return {
    async ping() {
      await version.getCode();
    },

    async listAppPods(namespace, applicationId) {
      const list = await core.listNamespacedPod({
        namespace,
        labelSelector: `${LABEL_MANAGED_BY}=${MANAGED_BY_VALUE},${LABEL_APPLICATION_ID}=${applicationId}`,
      });
      return list.items.map(toPodSummary);
    },

    async readPodLogs(namespace, pod, options) {
      try {
        return await core.readNamespacedPodLog({
          namespace,
          name: pod,
          container: options.container,
          tailLines: options.tailLines,
          limitBytes: options.limitBytes,
          previous: options.previous,
        });
      } catch (err) {
        // 400: container not started yet, or no previous container to read.
        if (httpStatusCode(err) === 400) return null;
        throw err;
      }
    },
  };
}
