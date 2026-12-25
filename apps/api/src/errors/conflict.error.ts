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
  | "INVITE_EXISTS";

export class ConflictError extends AppError {
  constructor(code: ConflictCode, message: string) {
    super(409, code, message);
  }
}
