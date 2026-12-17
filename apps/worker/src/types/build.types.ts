import type { ApplicationSource, ApplicationStatus, BuildStatus } from "@minipaas/db";

/**
 * Why a successful build was not deployed. Stored on the build (`deploy_error_code`) and
 * safe to show:
 * - IMAGE_NOT_FOUND: the registry has no image tagged with the commit.
 * - IMAGE_NOT_PUBLIC: anonymous pulls are refused (private or missing package).
 * - INVALID_IMAGE: the app's image repository isn't a valid name on the configured registry.
 * - REGISTRY_UNAVAILABLE: the registry couldn't be reached on any attempt.
 * - SUPERSEDED: a newer build of the app was already deployed.
 * - INTERNAL_ERROR: anything else, after the job's attempts ran out.
 */
export type BuildDeployErrorCode =
  | "IMAGE_NOT_FOUND"
  | "IMAGE_NOT_PUBLIC"
  | "INVALID_IMAGE"
  | "REGISTRY_UNAVAILABLE"
  | "SUPERSEDED"
  | "INTERNAL_ERROR";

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
  | { kind: "not_deployed"; code: "SUPERSEDED" };

export type QueueBuildResult =
  | { status: "queued"; deploymentId: string }
  /** The app has a QUEUED or APPLYING deployment; try again later. */
  | { status: "busy" }
  /** Re-checked under the app's row lock; nothing was queued. */
  | { status: "blocked"; blocker: BuildDeployBlocker };
