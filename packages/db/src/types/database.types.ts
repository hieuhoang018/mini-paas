export interface CreatePrismaClientOptions {
  connectionString: string;
  /** Fail fast instead of hanging when the database is unreachable. */
  connectionTimeoutMs?: number;
}

export interface DatabaseHealth {
  status: "ok" | "error";
  latencyMs: number;
  /** Safe summary only; never includes the connection string. */
  message?: string;
}
