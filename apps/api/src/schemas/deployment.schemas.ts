import { z } from "zod";
import {
  containerPortSchema,
  healthCheckPathSchema,
  imageSchema,
  resourcesSchema,
  uuidSchema,
} from "./common.schemas.js";

/**
 * Optional overrides. Any field given also updates the application's desired settings,
 * so the next deploy keeps it. `healthCheckPath: null` switches back to the TCP probe.
 */
export const createDeploymentBodySchema = z
  .strictObject({
    image: imageSchema.optional(),
    containerPort: containerPortSchema.optional(),
    resources: resourcesSchema.optional(),
    healthCheckPath: healthCheckPathSchema.nullable().optional(),
  })
  .default({});
export type CreateDeploymentBody = z.infer<typeof createDeploymentBodySchema>;

export const deploymentParamsSchema = z.strictObject({ deploymentId: uuidSchema });
