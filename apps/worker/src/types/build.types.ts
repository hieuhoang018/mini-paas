import type { ApplicationSource, ApplicationStatus, BuildStatus } from "@minipaas/db";

/** Why a successful build was not deployed; stored on the build. Shared with the API. */
export type { BuildDeployErrorCode } from "@minipaas/contracts";

/** What the worker reads to decide whether, and what, to deploy for one build. */
export interface BuildDeployContext {
  buildId: string;
  status: BuildStatus;
  commitSha: string;
  /** Set once the build was deployed (or recorded as not deployed). */
  deploymentId: string | null;
  deployErrorCode: string | null;
  applicationId: string;
  applicationStatus: ApplicationStatus;
  sourceType: ApplicationSource;
  /** The app's image repository without a tag, e.g. "ghcr.io/octo/app". */
  imageReference: string;
  /** Another build of the app, created after this one, already has a deployment. */
  newerBuildDeployed: boolean;
}

/** Reasons not to deploy a build, decided from its context alone. */
export type BuildDeployBlocker =
  | { kind: "done" }
  | { kind: "skip"; reason: "app_deleting" | "not_github" | "not_succeeded" }
  | { kind: "not_deployed"; code: "SUPERSEDED" | "PROJECT_QUOTA_EXCEEDED" };

export type QueueBuildResult =
  | { status: "queued"; deploymentId: string }
  /** The app has a QUEUED or APPLYING deployment; try again later. */
  | { status: "busy" }
  /** Re-checked under the app's row lock; nothing was queued. */
  | { status: "blocked"; blocker: BuildDeployBlocker };
