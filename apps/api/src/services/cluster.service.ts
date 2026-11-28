import type { ClusterStatusDto } from "@minipaas/contracts";
import type { ClusterReader } from "../types/cluster.types.js";

export interface ClusterService {
  /** Never throws: an unreachable cluster is a status, not an error. */
  getStatus(): Promise<ClusterStatusDto>;
}

export interface ClusterServiceDeps {
  cluster: ClusterReader | undefined;
  timeoutMs?: number;
  now?: () => Date;
}

const DEFAULT_TIMEOUT_MS = 3000;

export function createClusterService({
  cluster,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  now = () => new Date(),
}: ClusterServiceDeps): ClusterService {
  return {
    async getStatus() {
      const checkedAt = () => now().toISOString();
      if (!cluster) return { status: "not_configured", checkedAt: checkedAt() };

      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("cluster ping timed out")), timeoutMs);
      });
      try {
        await Promise.race([cluster.ping(), timeout]);
        return { status: "reachable", checkedAt: checkedAt() };
      } catch {
        return { status: "unreachable", checkedAt: checkedAt() };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
