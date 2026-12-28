import type { JobKindDto, JobStatusDto } from "@minipaas/contracts";

/** Raw numbers for the admin overview, as the repository reads them. */
export interface OverviewData {
  projects: number;
  appsByStatus: Record<string, number>;
  finished: { ready: number; failed: number };
  medianDurationMs: number | null;
  /** Only days with at least one finished deployment. */
  days: Array<{ date: string; ready: number; failed: number }>;
  jobs: { pending: number; running: number; oldestPendingAt: Date | null };
  workers: Array<{ workerId: string; startedAt: Date; lastSeenAt: Date; clusterOk: boolean }>;
  recentJobs: Array<{
    id: string;
    kind: JobKindDto;
    status: JobStatusDto;
    projectName: string | null;
    applicationName: string | null;
    applicationId: string | null;
    lastErrorCode: string | null;
    updatedAt: Date;
  }>;
  recentFailures: Array<{
    deploymentId: string;
    applicationId: string;
    applicationName: string;
    projectName: string;
    errorCode: string | null;
    finishedAt: Date;
  }>;
}
