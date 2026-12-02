import { commitTitle } from "../utils/commit-title.js";
import { toGithubId } from "../utils/ids.js";
import type {
  InstallationEvent,
  InstallationRepositoriesEvent,
  RepositoryEvent,
  WorkflowRunEvent,
} from "../types/webhook.types.js";
import { toBuildStatus } from "./build-status.js";
import {
  installationPayload,
  installationRepositoriesPayload,
  repositoryPayload,
  workflowRunPayload,
} from "./payload.schemas.js";

// Each parser takes the JSON body of a verified webhook and returns null when it doesn't have
// the expected shape. Call them only after verifyWebhookSignature.

const toDate = (value: string | null | undefined) => (value ? new Date(value) : null);
const toRepo = (r: { id: number; full_name: string }) => ({
  id: toGithubId(r.id),
  fullName: r.full_name,
});

export function parseWorkflowRunEvent(payload: unknown): WorkflowRunEvent | null {
  const parsed = workflowRunPayload.safeParse(payload);
  if (!parsed.success) return null;
  const { action, installation, repository, workflow_run: run } = parsed.data;
  return {
    action,
    installationId: toGithubId(installation.id),
    repository: toRepo(repository),
    run: {
      id: toGithubId(run.id),
      attempt: run.run_attempt,
      path: run.path,
      triggerEvent: run.event,
      headSha: run.head_sha,
      headBranch: run.head_branch,
      headRepositoryId: run.head_repository ? toGithubId(run.head_repository.id) : null,
      status: toBuildStatus(run.status ?? "", run.conclusion),
      conclusion: run.conclusion,
      commitTitle: commitTitle(run.head_commit?.message),
      htmlUrl: run.html_url,
      startedAt: toDate(run.run_started_at),
      updatedAt: toDate(run.updated_at),
    },
  };
}

export function parseInstallationEvent(payload: unknown): InstallationEvent | null {
  const parsed = installationPayload.safeParse(payload);
  if (!parsed.success) return null;
  const { action, installation } = parsed.data;
  return {
    action,
    installationId: toGithubId(installation.id),
    account: installation.account,
    suspendedAt: toDate(installation.suspended_at),
  };
}

export function parseInstallationRepositoriesEvent(
  payload: unknown,
): InstallationRepositoriesEvent | null {
  const parsed = installationRepositoriesPayload.safeParse(payload);
  if (!parsed.success) return null;
  const { action, installation, repositories_added, repositories_removed } = parsed.data;
  return {
    action,
    installationId: toGithubId(installation.id),
    added: repositories_added.map(toRepo),
    removed: repositories_removed.map(toRepo),
  };
}

export function parseRepositoryEvent(payload: unknown): RepositoryEvent | null {
  const parsed = repositoryPayload.safeParse(payload);
  if (!parsed.success) return null;
  const { action, installation, repository } = parsed.data;
  return {
    action,
    installationId: installation ? toGithubId(installation.id) : null,
    repository: toRepo(repository),
  };
}
