import type { UserRole } from "@minipaas/db";

/** The authenticated caller, attached to every /api/v1 request. */
export interface CurrentUser {
  id: string;
  email: string | null;
  displayName: string | null;
  role: UserRole;
}
