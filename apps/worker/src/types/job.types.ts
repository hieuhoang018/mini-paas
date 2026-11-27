import type { DeploymentErrorCode } from "@minipaas/db";

/** A job this worker holds the lease for. */
export interface ClaimedJob {
  id: string;
  deploymentId: string;
  /** Includes the current attempt (incremented on claim). */
  attemptCount: number;
  maxAttempts: number;
  lastErrorCode: DeploymentErrorCode | null;
  /** The worker that holds the lease; every write is fenced on it. */
  lockedBy: string;
}
