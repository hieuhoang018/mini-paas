import { parseGithubId } from "@minipaas/github";
import { z } from "zod";
import { uuidSchema } from "./common.schemas.js";

/** A GitHub id sent as a string (ids exceed what JSON numbers carry safely in general). */
export const githubIdSchema = z.string().transform((value, ctx) => {
  const id = parseGithubId(value);
  if (id === null) {
    ctx.addIssue({ code: "custom", message: "must be a GitHub id (digits)" });
    return z.NEVER;
  }
  return id;
});

export const linkInstallationBodySchema = z.strictObject({
  /** `installation_id` from GitHub's redirect to the setup URL. */
  installationId: githubIdSchema,
  /** `state` from the same redirect, as issued by GET /github/install-url. */
  state: z.string().min(1).max(512),
});

export const installationParamsSchema = z.strictObject({ installationId: uuidSchema });

export const githubSourceSchema = z.strictObject({
  installationId: uuidSchema,
  repositoryId: githubIdSchema,
  branch: z.string().min(1).max(255).optional(),
});
