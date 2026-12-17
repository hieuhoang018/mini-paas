import type { DeploymentErrorCode } from "@minipaas/db";
import type { BuildDeployErrorCode } from "./build.types.js";

/** Any code a job can end (or be retried) with. */
export type JobErrorCode = DeploymentErrorCode | BuildDeployErrorCode;

/** A classified failure: what users see, and whether trying again could help. */
export interface JobFailure<C extends JobErrorCode = DeploymentErrorCode> {
  code: C;
  /** Safe to show users: no raw cluster errors, stack traces, or internal names. */
  safeMessage: string;
  retryable: boolean;
}

export type DeploymentFailure = JobFailure<DeploymentErrorCode>;
