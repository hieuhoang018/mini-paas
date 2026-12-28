import type {
  AppFootprint,
  ProjectQuota,
  QuotaShortfall,
  RolloutQuotaInput,
} from "../types/quota.types.js";

/** Total CPU, memory, and pods reserved by these apps. */
export function sumFootprints(apps: readonly AppFootprint[]): ProjectQuota {
  return apps.reduce(
    (sum, app) => ({
      cpuMillicores: sum.cpuMillicores + app.cpuMillicores * app.replicas,
      memoryMiB: sum.memoryMiB + app.memoryMiB * app.replicas,
      pods: sum.pods + app.replicas,
    }),
    { cpuMillicores: 0, memoryMiB: 0, pods: 0 },
  );
}

/**
 * Whether a deploy fits the project quota at its peak: during a rolling update the old pods
 * keep running until the new ones are ready, so the app briefly reserves both. Returns the
 * first resource that wouldn't fit, or null.
 */
export function rolloutShortfall(
  { others, current, next }: RolloutQuotaInput,
  quota: ProjectQuota,
): QuotaShortfall | null {
  const peak = sumFootprints([...others, ...(current ? [current] : []), next]);
  if (peak.cpuMillicores > quota.cpuMillicores) {
    return { resource: "cpu", needed: peak.cpuMillicores, limit: quota.cpuMillicores };
  }
  if (peak.memoryMiB > quota.memoryMiB) {
    return { resource: "memory", needed: peak.memoryMiB, limit: quota.memoryMiB };
  }
  if (peak.pods > quota.pods) return { resource: "pods", needed: peak.pods, limit: quota.pods };
  return null;
}
