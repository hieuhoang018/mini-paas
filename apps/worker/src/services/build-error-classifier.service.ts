import { RegistryUnavailableError } from "@minipaas/github";
import { FAILURE_MESSAGES } from "../constants/failure-messages.js";
import type { BuildDeployErrorCode } from "../types/build.types.js";
import type { JobFailure } from "../types/failure.types.js";

/** Maps an error thrown while deploying a build. Both kinds are worth another attempt. */
export function classifyBuildError(err: unknown): JobFailure<BuildDeployErrorCode> {
  if (err instanceof RegistryUnavailableError) {
    return {
      code: "REGISTRY_UNAVAILABLE",
      safeMessage: FAILURE_MESSAGES.registryUnavailable,
      retryable: true,
    };
  }
  // e.g. a transient DB error; bounded by the job's maxAttempts.
  return { code: "INTERNAL_ERROR", safeMessage: FAILURE_MESSAGES.unexpected, retryable: true };
}
