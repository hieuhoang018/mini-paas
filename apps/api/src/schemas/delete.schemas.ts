import { z } from "zod";

/** Destructive requests must repeat the resource's slug: `DELETE ...?confirm=<slug>`. */
export const deleteQuerySchema = z.strictObject({
  confirm: z.string().min(1, "pass ?confirm=<slug> to confirm"),
});

export type DeleteQuery = z.infer<typeof deleteQuerySchema>;
