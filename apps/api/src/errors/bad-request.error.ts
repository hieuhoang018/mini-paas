import { AppError } from "./app-error.js";

export type BadRequestCode =
  | "INVALID_INSTALL_STATE"
  | "REPOSITORY_NOT_ACCESSIBLE"
  | "BRANCH_NOT_FOUND"
  | "UNSUPPORTED_REPOSITORY_NAME"
  | "GITHUB_APP_IMAGE"
  | "INVALID_WEBHOOK"
  | "GITHUB_USER_NOT_FOUND"
  | "ENV_VAR_UNKNOWN";

/** A well-formed request the API can't act on, with a stable code. */
export class BadRequestError extends AppError {
  constructor(code: BadRequestCode, message: string) {
    super(400, code, message);
  }
}
