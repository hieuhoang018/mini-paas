/**
 * Response shapes of the public API (`/api/v1`), shared by the API and the dashboard.
 * Types only. Dates are ISO strings.
 */

export type ProjectStatus = "ACTIVE" | "DELETING";
export type ApplicationStatus = "NOT_DEPLOYED" | "DEPLOYING" | "RUNNING" | "FAILED" | "DELETING";
export type DeploymentStatus = "QUEUED" | "APPLYING" | "READY" | "FAILED" | "CANCELLED";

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
  status: ProjectStatus;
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
  status: DeploymentStatus;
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
  status: ApplicationStatus;
  latestDeployment: DeploymentDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface QueuedDeploymentDto {
  deploymentId: string;
  status: "QUEUED";
}

/** Response of the DELETE endpoints (202). */
export interface DeletionAcceptedDto {
  status: "DELETING";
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

export interface AuditEventDto {
  id: string;
  action: string;
  /** Null when the platform acted (the worker). */
  actor: { id: string; email: string } | null;
  projectId: string | null;
  applicationId: string | null;
  deploymentId: string | null;
  metadata: unknown;
  createdAt: string;
}

export interface RuntimePodDto {
  name: string;
  deploymentId: string | null;
  phase: string;
  ready: boolean;
  restartCount: number;
  /** Why it isn't healthy, e.g. CrashLoopBackOff, ImagePullBackOff, OOMKilled. */
  reason: string | null;
  createdAt: string | null;
}

export interface AppRuntimeDto {
  applicationId: string;
  desiredReplicas: number;
  readyReplicas: number;
  pods: RuntimePodDto[];
  observedAt: string;
}

/** `GET /api/v1/cluster`: whether the platform can reach Kubernetes right now. */
export interface ClusterStatusDto {
  /** `not_configured`: the API runs without cluster access (no KUBE_CONTEXT). */
  status: "reachable" | "unreachable" | "not_configured";
  checkedAt: string;
}

export interface ListDto<T> {
  items: T[];
}

export interface PageDto<T> {
  items: T[];
  /** Pass as `?cursor=` for the next page; null on the last page. */
  nextCursor: string | null;
}

export interface ValidationIssueDto {
  path: string;
  message: string;
}

/** Every error response: a stable `code`, a message safe to show, optional details. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: { issues?: ValidationIssueDto[] } & Record<string, unknown>;
  };
}
