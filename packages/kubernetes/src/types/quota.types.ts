/** Hard caps on what all the apps in one project may reserve together. */
export interface ProjectQuota {
  cpuMillicores: number;
  memoryMiB: number;
  pods: number;
}

/** What one app reserves while running: requests equal limits, per replica. */
export interface AppFootprint {
  cpuMillicores: number;
  memoryMiB: number;
  replicas: number;
}

export type QuotaResource = "cpu" | "memory" | "pods";

/** The first resource a deploy would exceed, in the resource's unit (millicores, MiB, pods). */
export interface QuotaShortfall {
  resource: QuotaResource;
  needed: number;
  limit: number;
}

export interface RolloutQuotaInput {
  /** The project's other apps that have pods (or may have them). */
  others: readonly AppFootprint[];
  /** The app's running settings; null when it has never been deployed. */
  current: AppFootprint | null;
  /** The settings being deployed. */
  next: AppFootprint;
}
