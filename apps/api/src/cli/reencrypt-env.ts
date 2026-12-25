import { createPrismaClient } from "@minipaas/db";
import { parseKeyring } from "@minipaas/secrets";
import { reencryptAll } from "../repositories/env-reencrypt.repository.js";

/**
 * `pnpm env:reencrypt`: moves every stored secret to the first key in ENV_ENCRYPTION_KEYS
 * (ADR 0003). Rotation: put a new key first, run this, then remove the old key.
 * Prints counts and the names of values it couldn't decrypt, never values or keys.
 */
const databaseUrl = process.env.DATABASE_URL;
const rawKeys = process.env.ENV_ENCRYPTION_KEYS;
if (!databaseUrl || !rawKeys?.trim()) {
  console.error("Usage: pnpm env:reencrypt   (needs DATABASE_URL and ENV_ENCRYPTION_KEYS in .env)");
  process.exit(2);
}

const keyring = parseKeyring(rawKeys);
const prisma = createPrismaClient({ connectionString: databaseUrl });
try {
  const result = await reencryptAll(prisma, keyring);
  console.log(
    `Re-encrypted ${result.variables} variable(s) and ${result.deployments} deployment snapshot(s) with key "${keyring.current.id}".`,
  );
  if (result.failed.length > 0) {
    console.error(
      `Could not decrypt ${result.failed.length} value(s) with any listed key: ${result.failed.join(", ")}. ` +
        "Add the key they were encrypted with, or set those secrets again.",
    );
    process.exitCode = 1;
  }
} finally {
  await prisma.$disconnect();
}
