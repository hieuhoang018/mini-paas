import { LIMITS } from "../constants/limits.js";
import { InvalidAppSpecError } from "../errors/invalid-app-spec.error.js";
import type { AppWorkloadSpec } from "../types/app-spec.types.js";
import { isDnsLabel, isDnsSubdomain } from "../utils/dns.js";
import { envNameProblem, utf8Bytes } from "../utils/env.js";
import { isUuid } from "../utils/ids.js";
import { ENV_LIMITS } from "../constants/env.js";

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
  assertValidEnv(spec.env ?? {});
}

function assertValidEnv(env: Readonly<Record<string, string>>): void {
  const entries = Object.entries(env);
  if (entries.length > ENV_LIMITS.maxVariables) {
    throw new InvalidAppSpecError("env", `must have at most ${ENV_LIMITS.maxVariables} variables`);
  }
  let total = 0;
  for (const [name, value] of entries) {
    const problem = envNameProblem(name);
    // Names only: values may be secrets and must never reach an error message.
    if (problem) throw new InvalidAppSpecError("env", `variable ${name} ${problem}`);
    if (typeof value !== "string" || utf8Bytes(value) > ENV_LIMITS.maxValueBytes) {
      throw new InvalidAppSpecError(
        "env",
        `variable ${name} must be a string of at most ${ENV_LIMITS.maxValueBytes} bytes`,
      );
    }
    total += utf8Bytes(value);
  }
  if (total > ENV_LIMITS.maxTotalBytes) {
    throw new InvalidAppSpecError(
      "env",
      `values must total at most ${ENV_LIMITS.maxTotalBytes} bytes`,
    );
  }
}
