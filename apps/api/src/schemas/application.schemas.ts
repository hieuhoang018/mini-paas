import { z } from "zod";
import {
  appSlugSchema,
  containerPortSchema,
  healthCheckPathSchema,
  imageSchema,
  nameSchema,
  resourcesSchema,
  uuidSchema,
} from "./common.schemas.js";
import { githubSourceSchema } from "./github.schemas.js";

/** Exactly one source: `image` (a public image) or `github` (builds from a repository). */
export const createApplicationBodySchema = z
  .strictObject({
    name: nameSchema,
    /** Derived from `name` when omitted. Also becomes the hostname label. */
    slug: appSlugSchema.optional(),
    image: imageSchema.optional(),
    github: githubSourceSchema.optional(),
    containerPort: containerPortSchema,
    resources: resourcesSchema.optional(),
    healthCheckPath: healthCheckPathSchema.optional(),
  })
  .superRefine((body, ctx) => {
    if ((body.image === undefined) === (body.github === undefined)) {
      ctx.addIssue({
        code: "custom",
        path: body.image === undefined ? ["image"] : ["github"],
        message: "give either image or github, not both",
      });
    }
  });
export type CreateApplicationBody = z.infer<typeof createApplicationBodySchema>;

export const applicationParamsSchema = z.strictObject({ applicationId: uuidSchema });
