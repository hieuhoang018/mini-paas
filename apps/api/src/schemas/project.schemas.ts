import { z } from "zod";
import { nameSchema, slugSchema, uuidSchema } from "./common.schemas.js";

export const createProjectBodySchema = z.strictObject({
  name: nameSchema,
  /** Derived from `name` when omitted. */
  slug: slugSchema.optional(),
});
export type CreateProjectBody = z.infer<typeof createProjectBodySchema>;

export const projectParamsSchema = z.strictObject({ projectId: uuidSchema });

/** `GET /projects?all=true`: every user's projects (admins only). */
export const listProjectsQuerySchema = z.strictObject({
  all: z.enum(["true", "false"]).optional(),
});
