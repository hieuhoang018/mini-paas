import { AppError } from "./app-error.js";

export class UnauthorizedError extends AppError {
  constructor() {
    super(401, "UNAUTHORIZED", "Sign in to continue");
  }
}
