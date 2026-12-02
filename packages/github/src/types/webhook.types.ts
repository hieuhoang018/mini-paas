import type { GithubAccount, GithubId } from "./github.types.js";

export type BuildStatus = "QUEUED" | "IN_PROGRESS" | "SUCCEEDED" | "FAILED" | "CANCELLED";

/** The parts of a `workflow_run` webhook MiniPaaS uses. */
export interface WorkflowRunEvent {
  /** "requested", "in_progress", or "completed". */
  action: string;
  installationId: GithubId;
  repository: { id: GithubId; fullName: string };
  run: {
    id: GithubId;
    attempt: number;
    /** Workflow file, e.g. ".github/workflows/minipaas.yml". */
    path: string;
    /** What triggered the run, e.g. "push" or "pull_request". */
    triggerEvent: string;
    headSha: string;
    headBranch: string | null;
    /** The repository the commit came from; differs from `repository` for fork PRs. */
    headRepositoryId: GithubId | null;
    status: BuildStatus;
    /** GitHub's raw conclusion, e.g. "failure"; null until completed. */
    conclusion: string | null;
    commitTitle: string | null;
    htmlUrl: string;
    startedAt: Date | null;
    updatedAt: Date | null;
  };
}

export interface InstallationEvent {
  /** "created", "deleted", "suspend", "unsuspend", "new_permissions_accepted". */
  action: string;
  installationId: GithubId;
  account: GithubAccount;
  suspendedAt: Date | null;
}

export interface InstallationRepositoriesEvent {
  /** "added" or "removed". */
  action: string;
  installationId: GithubId;
  added: { id: GithubId; fullName: string }[];
  removed: { id: GithubId; fullName: string }[];
}

/** Any `repository` event: carries the current full name (e.g. after "renamed"). */
export interface RepositoryEvent {
  action: string;
  installationId: GithubId | null;
  repository: { id: GithubId; fullName: string };
}
