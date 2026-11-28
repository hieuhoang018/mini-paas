import { z } from "zod";
import { DEFAULT_LOG_TAIL, MAX_LOG_TAIL } from "../constants/logs.js";

export const logQuerySchema = z.strictObject({
  tail: z.coerce.number().int().min(1).max(MAX_LOG_TAIL).default(DEFAULT_LOG_TAIL),
  /** `?previous=true`: logs of the last crashed container, useful for crash loops. */
  previous: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});

export type LogQuery = z.infer<typeof logQuerySchema>;
