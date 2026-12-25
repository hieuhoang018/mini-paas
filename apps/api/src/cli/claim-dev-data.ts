import { createPrismaClient } from "@minipaas/db";
import { createDevDataRepository } from "../repositories/dev-data.repository.js";

/**
 * `pnpm auth:claim-dev-data <github-login>`: hands the dev admin's projects and GitHub
 * installations to a user who has signed in with GitHub (ADR 0002). Run once, after the
 * switch to AUTH_MODE=github and that user's first sign-in.
 */
const MESSAGES = {
  no_dev_admin: "No dev admin found (DEV_ADMIN_EMAIL); there is nothing to hand over.",
  no_such_user: "Nobody signs in with that GitHub login yet: sign in once first, then rerun.",
  user_disabled: "That user is disabled.",
  slug_clash:
    "That user already has a project with the same slug as one of the dev admin's; rename one and rerun.",
} as const;

const login = process.argv[2]?.trim();
const databaseUrl = process.env.DATABASE_URL;
if (!login || !databaseUrl) {
  console.error("Usage: pnpm auth:claim-dev-data <github-login>   (needs DATABASE_URL in .env)");
  process.exit(2);
}

const prisma = createPrismaClient({ connectionString: databaseUrl });
try {
  const result = await createDevDataRepository(prisma).claim(
    process.env.DEV_ADMIN_EMAIL ?? "admin@localhost",
    login,
  );
  if (!result.ok) {
    console.error(MESSAGES[result.reason]);
    process.exitCode = 1;
  } else {
    console.log(
      `Moved ${result.projects} project(s) and ${result.installations} GitHub installation(s) to ${login}.`,
    );
  }
} finally {
  await prisma.$disconnect();
}
