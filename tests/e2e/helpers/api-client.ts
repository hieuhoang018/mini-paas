import { apiBaseUrl } from "./e2e-env.js";

export interface DeploymentView {
  id: string;
  status: "QUEUED" | "APPLYING" | "READY" | "FAILED" | "CANCELLED";
  image: string;
  trigger: "MANUAL" | "GITHUB_BUILD";
  commitSha: string | null;
  build: { id: string; commitMessage: string | null; runUrl: string | null } | null;
  error: { code: string; message: string } | null;
}

export interface BuildView {
  id: string;
  status: "QUEUED" | "IN_PROGRESS" | "SUCCEEDED" | "FAILED" | "CANCELLED";
  commitSha: string;
  imageDigest: string | null;
  deployErrorCode: string | null;
  deploymentId: string | null;
}

export interface InstallationView {
  id: string;
  githubInstallationId: string;
  accountLogin: string;
}

export interface ApplicationView {
  id: string;
  slug: string;
  image: string;
  source: { type: "IMAGE" | "GITHUB" };
  latestDeployment: { id: string } | null;
  hostname: string;
  url: string;
  status: string;
}

export interface LogsView {
  pods: Array<{ pod: string; ready: boolean; lines: string[]; truncated: boolean }>;
}

export interface RuntimeView {
  desiredReplicas: number;
  readyReplicas: number;
  pods: Array<{ name: string; ready: boolean; reason: string | null }>;
}

export interface EventView {
  action: string;
  actor: { name: string } | null;
  metadata: Record<string, unknown>;
}

export interface EnvVarView {
  name: string;
  secret: boolean;
  value: string | null;
}

export interface ProjectView {
  id: string;
  slug: string;
  namespace: string;
}

export interface MeView {
  id: string;
  role: "ADMIN" | "DEVELOPER";
  githubLogin: string | null;
  authMode: "dev" | "github";
}

/** The parts of `GET /admin/overview` the e2e checks. */
export interface AdminOverviewView {
  apps: { total: number; running: number };
  jobs: { pending: number; running: number; oldestPendingAt: string | null };
  deployments: { ready: number; failed: number; medianDurationMs: number | null };
  workers: Array<{ id: string; online: boolean; clusterOk: boolean }>;
  recentFailures: Array<{ applicationId: string; errorCode: string | null }>;
}

/**
 * Thin JSON client for the platform API, as an external caller would use it. `headers` go on
 * every request: with GitHub sign-in, the session cookie and the dashboard
 * `Origin` the API requires on changes.
 */
export function createApiClient(baseUrl = apiBaseUrl(), headers: Record<string, string> = {}) {
  const send = (method: string, path: string, body?: unknown) =>
    fetch(`${baseUrl}${path}`, {
      method,
      headers: body === undefined ? headers : { ...headers, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await send(method, path, body);
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${text}`);
    return JSON.parse(text) as T;
  }

  /** Status code only, for checking errors and 404s. */
  async function status(method: string, path: string, body?: unknown): Promise<number> {
    const res = await send(method, path, body);
    await res.body?.cancel();
    return res.status;
  }

  /** Status and the error code, for refusals. */
  async function refusal(method: string, path: string, body?: unknown) {
    const res = await send(method, path, body);
    const json = (await res.json().catch(() => null)) as { error?: { code?: string } } | null;
    return { status: res.status, code: json?.error?.code ?? null };
  }

  return {
    status,
    refusal,
    ready: () => call<{ status: string }>("GET", "/health/ready"),
    getMe: () => call<MeView>("GET", "/api/v1/me"),
    /** `all`: everyone's projects (admins only). */
    listProjects: (all = false) =>
      call<{ items: ProjectView[] }>("GET", `/api/v1/projects${all ? "?all=true" : ""}`),
    createInvite: (githubLogin: string, role: "ADMIN" | "DEVELOPER") =>
      call<{ id: string; githubLogin: string }>("POST", "/api/v1/invites", { githubLogin, role }),
    updateUser: (id: string, patch: { role?: string; disabled?: boolean }) =>
      call<{ id: string; disabled: boolean }>("PATCH", `/api/v1/users/${id}`, patch),
    createProject: (name: string) => call<ProjectView>("POST", "/api/v1/projects", { name }),
    createApplication: (projectId: string, body: Record<string, unknown>) =>
      call<ApplicationView>("POST", `/api/v1/projects/${projectId}/applications`, body),
    getApplication: (id: string) => call<ApplicationView>("GET", `/api/v1/applications/${id}`),
    deploy: (applicationId: string, overrides: Record<string, unknown> = {}) =>
      call<{ deploymentId: string; status: string }>(
        "POST",
        `/api/v1/applications/${applicationId}/deployments`,
        overrides,
      ),
    putEnv: (applicationId: string, variables: unknown[]) =>
      call<{ variables: EnvVarView[] }>("PUT", `/api/v1/applications/${applicationId}/env`, {
        variables,
      }),
    getAdminOverview: () => call<AdminOverviewView>("GET", "/api/v1/admin/overview"),
    getDeployment: (id: string) => call<DeploymentView>("GET", `/api/v1/deployments/${id}`),
    deleteApplication: (id: string, confirm: string) =>
      call<{ status: string }>("DELETE", `/api/v1/applications/${id}?confirm=${confirm}`),
    deleteProject: (id: string, confirm: string) =>
      call<{ status: string }>("DELETE", `/api/v1/projects/${id}?confirm=${confirm}`),
    getRuntime: (applicationId: string) =>
      call<RuntimeView>("GET", `/api/v1/applications/${applicationId}/runtime`),
    getApplicationEvents: (applicationId: string) =>
      call<{ items: EventView[] }>("GET", `/api/v1/applications/${applicationId}/events?limit=100`),
    getProjectEvents: (projectId: string) =>
      call<{ items: EventView[] }>("GET", `/api/v1/projects/${projectId}/events?limit=100`),
    getInstallUrl: () => call<{ url: string }>("GET", "/api/v1/github/install-url"),
    linkInstallation: (installationId: string, state: string) =>
      call<InstallationView>("POST", "/api/v1/github/installations", { installationId, state }),
    listRepositories: (installationId: string) =>
      call<{ items: Array<{ id: string; fullName: string; defaultBranch: string }> }>(
        "GET",
        `/api/v1/github/installations/${installationId}/repositories`,
      ),
    listBuilds: (applicationId: string) =>
      call<{ items: BuildView[] }>("GET", `/api/v1/applications/${applicationId}/builds`),
    getLogs: (applicationId: string, tail = 50) =>
      call<LogsView>("GET", `/api/v1/applications/${applicationId}/logs?tail=${tail}`),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
