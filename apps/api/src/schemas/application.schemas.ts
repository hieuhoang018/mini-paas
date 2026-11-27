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

export const createApplicationBodySchema = z.strictObject({
  name: nameSchema,
  /** Derived from `name` when omitted. Also becomes the hostname label. */
  slug: appSlugSchema.optional(),
  image: imageSchema,
  containerPort: containerPortSchema,
  resources: resourcesSchema.optional(),
  healthCheckPath: healthCheckPathSchema.optional(),
});
export type CreateApplicationBody = z.infer<typeof createApplicationBodySchema>;

export const applicationParamsSchema = z.strictObject({ applicationId: uuidSchema });
