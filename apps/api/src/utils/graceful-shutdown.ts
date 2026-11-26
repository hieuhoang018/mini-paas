import type { FastifyInstance } from "fastify";

const SIGNALS = ["SIGINT", "SIGTERM"] as const;

/** Closes the server cleanly on SIGINT/SIGTERM so in-flight requests can finish. */
export function registerGracefulShutdown(app: FastifyInstance): void {
  for (const signal of SIGNALS) {
    process.once(signal, () => {
      app.log.info({ signal }, "shutting down");
      app.close().then(
        () => process.exit(0),
        (err: unknown) => {
          app.log.error(err, "error during shutdown");
          process.exit(1);
        },
      );
    });
  }
}
