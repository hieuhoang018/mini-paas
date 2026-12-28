/**
 * Response shapes of the public API (`/api/v1`), shared by the API and the dashboard.
 * Types only. Dates are ISO strings.
 */

export type ProjectStatus = "ACTIVE" | "DELETING";
export type ApplicationStatus = "NOT_DEPLOYED" | "DEPLOYING" | "RUNNING" | "FAILED" | "DELETING";
export type DeploymentStatus = "QUEUED" | "APPLYING" | "READY" | "FAILED" | "CANCELLED";
/** MANUAL: a user deployed, retried, or rolled back. GITHUB_BUILD: a successful build. */
export type DeploymentTrigger = "MANUAL" | "GITHUB_BUILD";
export type BuildStatus = "QUEUED" | "IN_PROGRESS" | "SUCCEEDED" | "FAILED" | "CANCELLED";

export type UserRole = "ADMIN" | "DEVELOPER";

export interface UserDto {
  id: string;
  /** What to show for this user: display name, else email, else "Unknown user". */
  name: string;
  /** Not every sign-in provider shares one. */
  email: string | null;
  role: UserRole;
}

/** `dev`: everyone is the local admin (loopback only). `github`: invite-only GitHub sign-in. */
export type AuthMode = "dev" | "github";

/** The signed-in user (`GET /me`). */
export interface MeDto extends UserDto {
  /** GitHub username they sign in with; null for the dev admin. */
  githubLogin: string | null;
  /** Dev mode has no sign-out. */
  authMode: AuthMode;
  limits: UserLimitsDto;
}

/** What each user may create; the same for everyone, admins included. */
export interface UserLimitsDto {
  /** Projects one user may own; projects being deleted don't count. */
  projectsPerUser: number;
  /** Apps one project may hold; apps being deleted don't count. */
  appsPerProject: number;
}

export interface QuotaUsageDto {
  used: number;
  limit: number;
}

/**
 * `GET /projects/:id/quota`. CPU in millicores and memory in MiB, reserved by apps that may
 * have pods (deployed at least once); a deploy briefly needs room for its new pod as well.
 */
export interface ProjectQuotaDto {
  apps: QuotaUsageDto;
  cpuMillicores: QuotaUsageDto;
  memoryMiB: QuotaUsageDto;
  pods: QuotaUsageDto;
}

/** A user as admins see them (`GET /users`). */
export interface UserSummaryDto extends UserDto {
  /** GitHub username they sign in with; null for the dev admin. */
  githubLogin: string | null;
  disabled: boolean;
  createdAt: string;
  lastSignInAt: string | null;
}

/** A pending invitation (`GET /invites`). The invited person signs in with this GitHub account. */
export interface InviteDto {
  id: string;
  githubLogin: string;
  role: UserRole;
  invitedBy: { id: string; name: string };
  createdAt: string;
  expiresAt: string;
}

export interface ProjectDto {
  id: string;
  name: string;
  slug: string;
  /** Compare with `/me` to tell an admin's view of someone else's project. */
  ownerId: string;
  owner: { id: string; name: string };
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
  trigger: DeploymentTrigger;
  /** The commit a GitHub build deployed; null for image apps. */
  commitSha: string | null;
  /** The build that produced this deployment; null for manual deploys. */
  build: DeploymentBuildDto | null;
  requestedById: string;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  /** Queued to finished (READY, FAILED, CANCELLED), in milliseconds; null while running. */
  durationMs: number | null;
}

/** Where an app's image comes from. */
export type ApplicationSourceDto =
  | { type: "IMAGE" }
  | {
      type: "GITHUB";
      /** "owner/name". */
      repository: string;
      branch: string;
      /** Only runs of this workflow file deploy, e.g. ".github/workflows/minipaas.yml". */
      workflowPath: string;
    };

/** One environment variable. `value` is always null for secrets: they are write-only. */
export interface EnvVarDto {
  name: string;
  secret: boolean;
  value: string | null;
  updatedAt: string;
}

export interface EnvVarsDto {
  variables: EnvVarDto[];
}

/**
 * One item of `PUT /applications/:id/env`. `keep: true` leaves a stored secret unchanged
 * (the client never has its value).
 */
export type EnvVarInput =
  | { name: string; secret: false; value: string }
  | { name: string; secret: true; value: string }
  | { name: string; secret: true; keep: true };

export interface ApplicationDto {
  id: string;
  projectId: string;
  name: string;
  slug: string;
  source: ApplicationSourceDto;
  /** Image apps: the image to deploy. GitHub apps: the GHCR repository builds push to. */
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

/** A GitHub App installation linked to the current user. GitHub ids are strings. */
export interface GithubInstallationDto {
  id: string;
  githubInstallationId: string;
  accountLogin: string;
  accountType: string;
  suspended: boolean;
  createdAt: string;
}

/** `GET /github/status`: whether this MiniPaaS has a GitHub App configured. */
export interface GithubStatusDto {
  configured: boolean;
  /** The App's URL name on github.com, e.g. "minipaas-local"; null when not configured. */
  appSlug: string | null;
}

/** `GET /github/install-url`: send the browser here to install the App. */
export interface GithubInstallUrlDto {
  url: string;
  /** When the embedded `state` stops being accepted. */
  expiresAt: string;
}

/** A repository a linked installation can access. GitHub ids are strings. */
export interface GithubRepositoryDto {
  id: string;
  /** "owner/name". */
  fullName: string;
  defaultBranch: string;
  private: boolean;
}

/** The build behind a GITHUB_BUILD deployment. */
export interface DeploymentBuildDto {
  id: string;
  commitMessage: string | null;
  runUrl: string | null;
}

/**
 * Why a successful build wasn't deployed:
 * - IMAGE_NOT_FOUND: no image is tagged with the commit.
 * - IMAGE_NOT_PUBLIC: anonymous pulls are refused (private or missing package).
 * - INVALID_IMAGE: the app's image path isn't valid on the configured registry.
 * - REGISTRY_UNAVAILABLE: the registry couldn't be reached on any attempt.
 * - SUPERSEDED: a newer build was already deployed.
 * - PROJECT_QUOTA_EXCEEDED: deploying it would go over the project's CPU, memory, or pod quota.
 * - INTERNAL_ERROR: anything else.
 */
export type BuildDeployErrorCode =
  | "IMAGE_NOT_FOUND"
  | "IMAGE_NOT_PUBLIC"
  | "INVALID_IMAGE"
  | "REGISTRY_UNAVAILABLE"
  | "SUPERSEDED"
  | "PROJECT_QUOTA_EXCEEDED"
  | "INTERNAL_ERROR";

/** One GitHub Actions run of an app's build workflow. */
export interface BuildDto {
  id: string;
  applicationId: string;
  status: BuildStatus;
  /** 1 for the first run; higher when the workflow run was re-run. */
  runAttempt: number;
  commitSha: string;
  commitMessage: string | null;
  branch: string;
  /** GitHub's conclusion when finished, e.g. "failure". */
  conclusion: string | null;
  runUrl: string | null;
  imageDigest: string | null;
  /** Why a successful build wasn't deployed (a BuildDeployErrorCode; string for new codes). */
  deployErrorCode: string | null;
  deploymentId: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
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
  actor: { id: string; name: string } | null;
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

/** Counts for one UTC day of the overview's deployment chart. */
export interface DeploymentDayDto {
  /** YYYY-MM-DD (UTC). */
  date: string;
  ready: number;
  failed: number;
}

export interface WorkerStatusDto {
  id: string;
  startedAt: string;
  lastSeenAt: string;
  /** Seen within the last 30 seconds. */
  online: boolean;
  /** Whether its last Kubernetes API call worked. */
  clusterOk: boolean;
}

export type JobKindDto = "DEPLOY" | "DEPLOY_BUILD" | "DELETE_APPLICATION" | "DELETE_PROJECT";
export type JobStatusDto = "PENDING" | "CLAIMED" | "DONE" | "FAILED";

export interface RecentJobDto {
  id: string;
  kind: JobKindDto;
  status: JobStatusDto;
  /** Null once the project or app is gone. */
  projectName: string | null;
  applicationName: string | null;
  applicationId: string | null;
  lastErrorCode: string | null;
  updatedAt: string;
}

export interface RecentFailureDto {
  deploymentId: string;
  applicationId: string;
  applicationName: string;
  projectName: string;
  errorCode: string | null;
  finishedAt: string;
}

/** `GET /admin/overview` (admins): the whole platform at a glance. */
export interface AdminOverviewDto {
  generatedAt: string;
  /** Projects not being deleted. */
  projects: number;
  apps: { total: number; running: number; failed: number; deploying: number };
  /** Deployments that finished in the last `days` days. */
  deployments: {
    days: number;
    ready: number;
    failed: number;
    /** ready / (ready + failed); null when none finished. */
    successRate: number | null;
    /** Median queued-to-ready time of READY deployments; null when none. */
    medianDurationMs: number | null;
    daily: DeploymentDayDto[];
  };
  jobs: { pending: number; running: number; oldestPendingAt: string | null };
  workers: WorkerStatusDto[];
  recentJobs: RecentJobDto[];
  recentFailures: RecentFailureDto[];
}
