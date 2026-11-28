import { AppError } from "./app-error.js";

/** A destructive request whose `confirm` value doesn't match the resource's slug. */
export class ConfirmationError extends AppError {
  constructor(expected: string) {
    super(400, "CONFIRMATION_MISMATCH", `To confirm, pass ?confirm=${expected}`);
  }
}
