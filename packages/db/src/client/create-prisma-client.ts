import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import type { CreatePrismaClientOptions } from "../types/database.types.js";

const DEFAULT_CONNECTION_TIMEOUT_MS = 5_000;

/** One client per process. Callers own its lifecycle and must `$disconnect()` on shutdown. */
export function createPrismaClient(options: CreatePrismaClientOptions): PrismaClient {
  if (!options.connectionString) {
    throw new Error("A database connection string is required (DATABASE_URL)");
  }
  const adapter = new PrismaPg({
    connectionString: options.connectionString,
    connectionTimeoutMillis: options.connectionTimeoutMs ?? DEFAULT_CONNECTION_TIMEOUT_MS,
  });
  return new PrismaClient({ adapter });
}
