import type { BuildDeployBlocker, BuildDeployContext } from "../types/build.types.js";

/**
 * Why this build must not be deployed now, or null when it should be. Pure, so the worker
 * can check before asking the registry and the repository can check again under the lock.
 */
export function buildDeployBlocker(ctx: BuildDeployContext): BuildDeployBlocker | null {
  if (ctx.deploymentId !== null || ctx.deployErrorCode !== null) return { kind: "done" };
  if (ctx.applicationStatus === "DELETING") return { kind: "skip", reason: "app_deleting" };
  if (ctx.sourceType !== "GITHUB") return { kind: "skip", reason: "not_github" };
  if (ctx.status !== "SUCCEEDED") return { kind: "skip", reason: "not_succeeded" };
  if (ctx.newerBuildDeployed) return { kind: "not_deployed", code: "SUPERSEDED" };
  return null;
}
