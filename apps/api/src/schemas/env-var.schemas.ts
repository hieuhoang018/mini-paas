import { ENV_LIMITS, envNameProblem, utf8Bytes } from "@minipaas/kubernetes";
import { z } from "zod";

const envNameSchema = z.string().superRefine((name, ctx) => {
  const problem = envNameProblem(name);
  if (problem) ctx.addIssue({ code: "custom", message: `Name ${problem}` });
});

// Messages never include the value: it may be a secret.
const envValueSchema = z
  .string()
  .refine((value) => utf8Bytes(value) <= ENV_LIMITS.maxValueBytes, {
    message: `Value must be at most ${ENV_LIMITS.maxValueBytes / 1024} KiB`,
  })
  .refine((value) => !value.includes("\0"), { message: "Value must not contain NUL characters" });

const envVarInputSchema = z.union([
  z.strictObject({ name: envNameSchema, secret: z.literal(false), value: envValueSchema }),
  z.strictObject({ name: envNameSchema, secret: z.literal(true), value: envValueSchema }),
  z.strictObject({ name: envNameSchema, secret: z.literal(true), keep: z.literal(true) }),
]);

/** The whole set; anything left out is removed. Total size is checked by the service. */
export const replaceEnvVarsBodySchema = z.strictObject({
  variables: z
    .array(envVarInputSchema)
    .max(ENV_LIMITS.maxVariables, `At most ${ENV_LIMITS.maxVariables} variables`)
    .superRefine((items, ctx) => {
      const seen = new Set<string>();
      items.forEach((item, index) => {
        if (seen.has(item.name)) {
          ctx.addIssue({
            code: "custom",
            path: [index, "name"],
            message: `${item.name} is listed more than once`,
          });
        }
        seen.add(item.name);
      });
    }),
});
export type ReplaceEnvVarsBody = z.infer<typeof replaceEnvVarsBodySchema>;
