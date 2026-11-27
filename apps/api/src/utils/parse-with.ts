import type { z } from "zod";
import { ValidationError } from "../errors/validation.error.js";

/** Parses `data` with a Zod schema, throwing a ValidationError with per-field issues. */
export function parseWith<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    );
  }
  return result.data;
}
