import type { GithubSourceFields } from "./github.types.js";

/** Deployable settings, shared by Application (desired) and Deployment (snapshot). */
export interface WorkloadConfig {
  image: string;
  containerPort: number;
  cpuMillicores: number;
  memoryMiB: number;
  replicas: number;
  healthCheckPath: string | null;
}

export interface NewApplication extends WorkloadConfig {
  projectId: string;
  name: string;
  slug: string;
  hostname: string;
  /** Set for apps built from GitHub; image apps leave it out. */
  source?: GithubSourceFields;
}
