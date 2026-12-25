import { ForbiddenError } from "../errors/forbidden.error.js";
import type { CurrentUser } from "../types/user.types.js";

/** Who is looking: enough to decide what they may see. */
export type Viewer = Pick<CurrentUser, "id" | "role">;

export const isAdmin = (viewer: Viewer): boolean => viewer.role === "ADMIN";

/**
 * Prisma filter on a project's owner. Developers see their own projects; admins see every
 * project (view and delete only, ADR 0002).
 */
export const projectScope = (viewer: Viewer): { ownerId?: string } =>
  isAdmin(viewer) ? {} : { ownerId: viewer.id };

/** Changes inside a project (new apps, deploys) are for its owner only, admins included. */
export function assertOwner(viewer: Viewer, ownerId: string): void {
  if (viewer.id !== ownerId) {
    throw new ForbiddenError(
      "NOT_OWNER",
      "Only the project's owner can change it; admins can view and delete it",
    );
  }
}

export function assertAdmin(viewer: Viewer): void {
  if (!isAdmin(viewer)) throw new ForbiddenError("ADMIN_ONLY", "Only admins can do this");
}
