import { LIMITS } from "../constants/limits.js";
import { InvalidAppSpecError } from "../errors/invalid-app-spec.error.js";
import type { AppWorkloadSpec } from "../types/app-spec.types.js";
import { isDnsLabel, isDnsSubdomain } from "../utils/dns.js";
import { isUuid } from "../utils/ids.js";

function assertIntInRange(field: string, value: number, range: { min: number; max: number }) {
  if (!Number.isInteger(value) || value < range.min || value > range.max) {
    throw new InvalidAppSpecError(
      field,
      `must be an integer from ${range.min} to ${range.max}, got ${value}`,
    );
  }
}

/**
 * Checks the invariants the builders rely on. User-facing validation (image allow-lists,
 * friendly messages) belongs in the API; this is the last line of defence.
 */
export function assertValidAppSpec(spec: AppWorkloadSpec): void {
  for (const field of ["projectId", "applicationId", "deploymentId"] as const) {
    if (!isUuid(spec[field])) throw new InvalidAppSpecError(field, "must be a lowercase UUID");
  }
  if (!isDnsLabel(spec.namespace)) {
    throw new InvalidAppSpecError("namespace", "must be an RFC 1123 DNS label");
  }
  if (!isDnsSubdomain(spec.hostname)) {
    throw new InvalidAppSpecError("hostname", "must be a lowercase DNS name");
  }
  if (spec.image.trim() === "" || /\s/.test(spec.image)) {
    throw new InvalidAppSpecError("image", "must be a non-empty image reference without spaces");
  }
  if (spec.healthCheckPath !== undefined && !/^\/[^\s]*$/.test(spec.healthCheckPath)) {
    throw new InvalidAppSpecError("healthCheckPath", "must start with / and contain no spaces");
  }
  assertIntInRange("containerPort", spec.containerPort, LIMITS.containerPort);
  assertIntInRange("cpuMillicores", spec.cpuMillicores, LIMITS.cpuMillicores);
  assertIntInRange("memoryMiB", spec.memoryMiB, LIMITS.memoryMiB);
  assertIntInRange("replicas", spec.replicas, LIMITS.replicas);
}
