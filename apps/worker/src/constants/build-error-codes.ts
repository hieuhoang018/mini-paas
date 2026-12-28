import type { BuildDeployErrorCode } from "../types/build.types.js";

export const BUILD_DEPLOY_ERROR_CODES: readonly BuildDeployErrorCode[] = [
  "IMAGE_NOT_FOUND",
  "IMAGE_NOT_PUBLIC",
  "INVALID_IMAGE",
  "REGISTRY_UNAVAILABLE",
  "SUPERSEDED",
  "PROJECT_QUOTA_EXCEEDED",
  "INTERNAL_ERROR",
];
