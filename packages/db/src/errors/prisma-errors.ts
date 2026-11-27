import { Prisma } from "../generated/prisma/client.js";

/**
 * If `err` is a unique-constraint violation, returns the violated index name
 * (e.g. "projects_owner_id_slug_key"). Keeps Prisma's error shape out of callers.
 */
export function uniqueViolationConstraint(err: unknown): string | undefined {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") {
    return undefined;
  }
  const meta = err.meta as
    { driverAdapterError?: { cause?: { constraint?: { index?: string } } } } | undefined;
  return meta?.driverAdapterError?.cause?.constraint?.index ?? "unknown";
}
