import { AppError } from "./app-error.js";

export type ConflictCode =
  | "SLUG_TAKEN"
  | "HOSTNAME_TAKEN"
  | "DEPLOYMENT_IN_PROGRESS"
  | "APPLICATION_DELETING"
  | "PROJECT_DELETING"
  | "PROJECT_NOT_EMPTY"
  | "INSTALLATION_LINKED_ELSEWHERE"
  | "INSTALLATION_SUSPENDED"
  | "LAST_ADMIN"
  | "ALREADY_A_USER"
  | "INVITE_EXISTS"
  | "PROJECT_LIMIT_REACHED"
  | "APP_LIMIT_REACHED"
  | "PROJECT_QUOTA_EXCEEDED";

export class ConflictError extends AppError {
  constructor(code: ConflictCode, message: string, details?: unknown) {
    super(409, code, message, details);
  }
}
