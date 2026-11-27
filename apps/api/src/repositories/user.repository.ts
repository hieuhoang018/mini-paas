import type { PrismaClient, User } from "@minipaas/db";

export interface UserRepository {
  /** Creates the user if missing; returns the existing row otherwise. */
  ensureByEmail(email: string): Promise<User>;
}

export function createUserRepository(prisma: PrismaClient): UserRepository {
  return {
    ensureByEmail: (email) =>
      prisma.user.upsert({ where: { email }, update: {}, create: { email, role: "ADMIN" } }),
  };
}
