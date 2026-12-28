/** Container waiting reasons that mean the image will not start without a new deploy. */
export const IMAGE_PULL_FAILURE_REASONS = new Set(["ImagePullBackOff"]);
export const INVALID_IMAGE_REASONS = new Set(["InvalidImageName"]);
export const CRASH_REASONS = new Set(["CrashLoopBackOff"]);
/** Deployment `Progressing` condition reason when progressDeadlineSeconds passes. */
export const PROGRESS_DEADLINE_EXCEEDED = "ProgressDeadlineExceeded";
/** Deployment `ReplicaFailure` condition reason when its ReplicaSet can't create pods. */
export const REPLICA_FAILED_CREATE = "FailedCreate";
/** Part of the ResourceQuota admission error ("... is forbidden: exceeded quota: ..."). */
export const QUOTA_EXCEEDED_MESSAGE = "exceeded quota";
