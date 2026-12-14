import type { BuildStatus } from "@minipaas/db";

const RANK: Record<BuildStatus, number> = {
  QUEUED: 0,
  IN_PROGRESS: 1,
  SUCCEEDED: 2,
  FAILED: 2,
  CANCELLED: 2,
};

export const isFinished = (status: BuildStatus): boolean => RANK[status] === 2;

/**
 * Builds only move forward (QUEUED → IN_PROGRESS → finished), and a finished build never
 * changes, so late, re-ordered, or replayed events can't undo a result or trigger a deploy
 * twice.
 */
export const isBuildAdvance = (from: BuildStatus, to: BuildStatus): boolean =>
  RANK[to] > RANK[from];
