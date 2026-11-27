/**
 * Base class for expected errors. `code` is stable and machine-readable; `message` is safe
 * to show users. The error handler turns these into `{ error: { code, message, details } }`.
 */
export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
  }
}
