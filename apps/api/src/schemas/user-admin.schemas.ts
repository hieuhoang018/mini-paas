import { isGithubLogin } from "@minipaas/github";
import { z } from "zod";
import { uuidSchema } from "./common.schemas.js";

const roleSchema = z.enum(["ADMIN", "DEVELOPER"]);

export const userParamsSchema = z.strictObject({ userId: uuidSchema });
export const inviteParamsSchema = z.strictObject({ inviteId: uuidSchema });

export const updateUserBodySchema = z
  .strictObject({ role: roleSchema.optional(), disabled: z.boolean().optional() })
  .refine((body) => body.role !== undefined || body.disabled !== undefined, {
    message: "set role and/or disabled",
  });

export const createInviteBodySchema = z.strictObject({
  githubLogin: z.string().trim().refine(isGithubLogin, "must be a GitHub username"),
  role: roleSchema.default("DEVELOPER"),
});
export type CreateInviteBody = z.infer<typeof createInviteBodySchema>;
