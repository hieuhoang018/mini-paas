import type { FastifyError, FastifyInstance } from "fastify";
import { AppError } from "../errors/app-error.js";

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

const body = (code: string, message: string, details?: unknown): ErrorBody => ({
  error: details === undefined ? { code, message } : { code, message, details },
});

/**
 * Every error leaves as `{ error: { code, message, details? } }`. Expected errors keep
 * their code and message; anything unexpected is logged and returned as a generic 500, so
 * stack traces and internal details never reach clients.
 */
export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((err: FastifyError | AppError, request, reply) => {
    if (err instanceof AppError) {
      return reply.code(err.statusCode).send(body(err.code, err.message, err.details));
    }

    // Fastify's own client errors (malformed JSON, wrong content type, body too large).
    const status = err.statusCode ?? 500;
    if (status >= 400 && status < 500) {
      return reply.code(status).send(body("BAD_REQUEST", err.message));
    }

    request.log.error({ err }, "unhandled error");
    return reply.code(500).send(body("INTERNAL_ERROR", "Something went wrong"));
  });

  app.setNotFoundHandler((request, reply) =>
    reply.code(404).send(body("NOT_FOUND", `Route ${request.method} ${request.url} not found`)),
  );
}
