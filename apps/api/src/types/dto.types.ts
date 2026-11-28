/** Response shapes of the public API. Dates are ISO strings. */

export interface UserDto {
  id: string;
  email: string;
  role: string;
}

export interface ProjectDto {
  id: string;
  name: string;
  slug: string;
  namespace: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResourcesDto {
  cpuMillicores: number;
  memoryMiB: number;
}

export interface DeploymentDto {
  id: string;
  applicationId: string;
  status: string;
  image: string;
  containerPort: number;
  resources: ResourcesDto;
  replicas: number;
  healthCheckPath: string | null;
  error: { code: string; message: string | null } | null;
  requestedById: string;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface ApplicationDto {
  id: string;
  projectId: string;
  name: string;
  slug: string;
  image: string;
  containerPort: number;
  resources: ResourcesDto;
  replicas: number;
  healthCheckPath: string | null;
  hostname: string;
  url: string;
  status: string;
  latestDeployment: DeploymentDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface QueuedDeploymentDto {
  deploymentId: string;
  status: string;
}

export interface PodLogsDto {
  pod: string;
  deploymentId: string | null;
  phase: string;
  ready: boolean;
  restartCount: number;
  lines: string[];
  /** Output was cut by the byte cap, or a line was shortened. */
  truncated: boolean;
}

export interface AppLogsDto {
  applicationId: string;
  tail: number;
  previous: boolean;
  /** Newest pod first. Empty when the app has no running pods. */
  pods: PodLogsDto[];
}
