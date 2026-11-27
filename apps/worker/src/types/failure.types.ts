import type { DeploymentErrorCode } from "@minipaas/db";

/** A classified failure: what users see, and whether trying again could help. */
export interface DeploymentFailure {
  code: DeploymentErrorCode;
  /** Safe to show users: no raw cluster errors, stack traces, or internal names. */
  safeMessage: string;
  retryable: boolean;
}
