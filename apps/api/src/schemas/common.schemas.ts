import { LIMITS } from "@minipaas/kubernetes";
import { z } from "zod";
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from "../constants/defaults.js";
import { MAX_SLUG_LENGTH, RESERVED_SLUGS } from "../constants/slugs.js";

export const nameSchema = z.string().trim().min(1).max(100);

export const slugSchema = z
  .string()
  .max(MAX_SLUG_LENGTH)
  .regex(
    /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/,
    "must be lowercase letters, digits, and dashes, not starting or ending with a dash",
  );

export const appSlugSchema = slugSchema.refine((slug) => !RESERVED_SLUGS.has(slug), {
  message: "is reserved",
});

/**
 * OCI image reference: [registry[:port]/]name[/name...][:tag][@sha256:digest].
 * Lowercase repository names, as registries require.
 */
const IMAGE_REFERENCE =
  /^(?:[a-z0-9]+(?:[.-][a-z0-9]+)*(?::[0-9]{1,5})?\/)?[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*(?:\/[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*)*(?::[A-Za-z0-9_][A-Za-z0-9._-]{0,127})?(?:@sha256:[a-f0-9]{64})?$/;

export const imageSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .regex(IMAGE_REFERENCE, "must be a valid container image reference, e.g. nginx:1.28-alpine");

const intInRange = (range: { min: number; max: number }) =>
  z.number().int().min(range.min).max(range.max);

export const containerPortSchema = intInRange(LIMITS.containerPort);
export const cpuMillicoresSchema = intInRange(LIMITS.cpuMillicores);
export const memoryMiBSchema = intInRange(LIMITS.memoryMiB);

export const healthCheckPathSchema = z
  .string()
  .max(200)
  .regex(/^\/[^\s]*$/, "must start with / and contain no spaces");

export const resourcesSchema = z.strictObject({
  cpuMillicores: cpuMillicoresSchema.optional(),
  memoryMiB: memoryMiBSchema.optional(),
});

export const uuidSchema = z.uuid();

export const paginationQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
  cursor: uuidSchema.optional(),
});
