import type { JobKind } from "@minipaas/db";
import type { JobErrorCode } from "./failure.types.js";

/** A job this worker holds the lease for. */
export interface ClaimedJob {
  id: string;
  kind: JobKind;
  /** DEPLOY jobs only. */
  deploymentId: string | null;
  /** DEPLOY_BUILD jobs only. */
  buildId: string | null;
  /** Delete jobs: snapshot of the target (the rows may already be gone). */
  projectId: string | null;
  applicationId: string | null;
  namespace: string | null;
  /** Includes the current attempt (incremented on claim). */
  attemptCount: number;
  maxAttempts: number;
  lastErrorCode: JobErrorCode | null;
  /** The worker that holds the lease; every write is fenced on it. */
  lockedBy: string;
}

export type DeployJob = ClaimedJob & { kind: "DEPLOY"; deploymentId: string };
export type DeployBuildJob = ClaimedJob & { kind: "DEPLOY_BUILD"; buildId: string };
export type DeleteApplicationJob = ClaimedJob & {
  kind: "DELETE_APPLICATION";
  projectId: string;
  applicationId: string;
  namespace: string;
};
export type DeleteProjectJob = ClaimedJob & {
  kind: "DELETE_PROJECT";
  projectId: string;
  namespace: string;
};
export type DeleteJob = DeleteApplicationJob | DeleteProjectJob;
