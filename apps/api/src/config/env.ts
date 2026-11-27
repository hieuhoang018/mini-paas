import type { ApiConfig } from "../types/config.types.js";
import { parsePort } from "../utils/parse-port.js";

const DEFAULT_PORT = 3001;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required (copy .env.example to .env)");
  }
  return {
    // Listen on loopback by default; exposing the API is an explicit decision.
    host: env.API_HOST ?? "127.0.0.1",
    port: parsePort(env.API_PORT, DEFAULT_PORT, "API_PORT"),
    logLevel: env.LOG_LEVEL ?? "info",
    databaseUrl,
  };
}
