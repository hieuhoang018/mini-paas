import type { UserRepository } from "../repositories/user.repository.js";
import type { CurrentUser } from "../types/user.types.js";

/**
 * Local development only: makes sure the admin user exists so requests have an owner.
 * Replaced by real login before the API is ever exposed (config refuses non-loopback hosts).
 */
export async function ensureDevAdmin(users: UserRepository, email: string): Promise<CurrentUser> {
  const user = await users.ensureByEmail(email);
  return { id: user.id, email: user.email, displayName: user.displayName, role: user.role };
}
