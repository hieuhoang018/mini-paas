import { AppError } from "./app-error.js";

export type ForbiddenCode =
  "FORBIDDEN" | "ADMIN_ONLY" | "NOT_OWNER" | "ORIGIN_REJECTED" | "CANNOT_CHANGE_SELF";

/** Signed in, but not allowed. 401 (UnauthorizedError) means "not signed in". */
export class ForbiddenError extends AppError {
  constructor(code: ForbiddenCode, message: string) {
    super(403, code, message);
  }
}
