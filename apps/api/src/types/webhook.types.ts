import type { AuditEventInput, BuildStatus } from "@minipaas/db";

/** Headers and body of one webhook request, before anything is trusted. */
export interface IncomingWebhook {
  rawBody: Buffer;
  signature: string | undefined;
  event: string | undefined;
  deliveryId: string | undefined;
}

export type WebhookResult = { duplicate: true } | { duplicate: false; outcome: WebhookOutcome };

/** What the API did with a delivery. Stored on webhook_deliveries; never the payload. */
export type WebhookOutcome =
  | "pong"
  | "build_recorded"
  | "build_unchanged"
  | "no_matching_app"
  | "ignored_action"
  | "ignored_trigger"
  | "ignored_fork"
  | "ignored_branch"
  | "installation_updated"
  | "installation_removed"
  | "installation_suspended"
  | "installation_unsuspended"
  | "installation_not_linked"
  | "repository_renamed"
  | "repository_renamed_unsupported_name"
  | "repositories_changed"
  | "invalid_payload"
  | "ignored_event";

export interface DeliveryRecord {
  deliveryId: string;
  event: string;
  action: string | null;
  githubInstallationId: bigint | null;
}

/** An app a workflow run builds for. */
export interface BuildTarget {
  applicationId: string;
  projectId: string;
}

export interface BuildFields {
  commitSha: string;
  commitMessage: string | null;
  branch: string;
  status: BuildStatus;
  conclusion: string | null;
  runUrl: string;
  startedAt: Date | null;
  finishedAt: Date | null;
}

export interface BuildKey {
  applicationId: string;
  githubRunId: bigint;
  runAttempt: number;
}

export interface KnownInstallation {
  id: string;
  accountLogin: string;
  suspendedAt: Date | null;
  removedAt: Date | null;
}

/** Database operations one delivery may do, all inside that delivery's transaction. */
export interface WebhookStore {
  /** GitHub apps on this repo, branch, and workflow whose installation is linked and usable. */
  findBuildTargets(query: {
    githubInstallationId: bigint;
    githubRepoId: bigint;
    branch: string;
    workflowPath: string;
  }): Promise<BuildTarget[]>;
  /**
   * Inserts the build if it doesn't exist (with `fields`), then locks and returns it. The lock
   * serializes concurrent deliveries for the same run.
   */
  lockBuild(
    key: BuildKey,
    fields: BuildFields,
  ): Promise<{ id: string; status: BuildStatus; created: boolean }>;
  updateBuild(id: string, fields: BuildFields): Promise<void>;
  /** Adds the DEPLOY_BUILD job for a build (at most one per build). */
  queueBuildDeploy(buildId: string, target: BuildTarget): Promise<void>;
  findInstallation(githubInstallationId: bigint): Promise<KnownInstallation | null>;
  updateInstallation(
    id: string,
    data: Partial<{
      accountLogin: string;
      accountType: string;
      suspendedAt: Date | null;
      removedAt: Date | null;
    }>,
  ): Promise<void>;
  /** Updates GitHub apps on this repo after a rename; returns how many. */
  renameRepository(
    githubRepoId: bigint,
    fullName: string,
    imageRepository: string | null,
  ): Promise<number>;
  audit(event: AuditEventInput): Promise<void>;
}
