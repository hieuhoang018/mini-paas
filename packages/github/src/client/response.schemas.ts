import { z } from "zod";
import { account } from "../webhooks/payload.schemas.js";

const id = z.number().int().positive();

export const installationResponse = z.object({
  id,
  account,
  suspended_at: z.iso.datetime({ offset: true }).nullish(),
});

export const accessTokenResponse = z.object({
  token: z.string().min(1),
  expires_at: z.iso.datetime({ offset: true }),
});

export const repositoriesResponse = z.object({
  total_count: z.number().int().nonnegative(),
  repositories: z.array(
    z.object({
      id,
      full_name: z.string().min(1),
      default_branch: z.string().min(1),
      private: z.boolean(),
    }),
  ),
});

/** Only "it exists" matters for a branch. */
export const branchResponse = z.object({ name: z.string() });
