/** Container waiting reasons that mean the image will not start without a new deploy. */
export const IMAGE_PULL_FAILURE_REASONS = new Set(["ImagePullBackOff"]);
export const INVALID_IMAGE_REASONS = new Set(["InvalidImageName"]);
export const CRASH_REASONS = new Set(["CrashLoopBackOff"]);
/** Deployment `Progressing` condition reason when progressDeadlineSeconds passes. */
export const PROGRESS_DEADLINE_EXCEEDED = "ProgressDeadlineExceeded";
