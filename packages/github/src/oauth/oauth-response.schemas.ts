import { z } from "zod";

/** The token endpoint answers 200 with either a token or an `error` field. */
export const tokenExchangeResponse = z.union([
  z.object({ access_token: z.string().min(1) }),
  z.object({ error: z.string().min(1) }),
]);

export const githubUserResponse = z.object({
  id: z.number().int().positive(),
  login: z.string().min(1),
  name: z.string().nullish(),
});
