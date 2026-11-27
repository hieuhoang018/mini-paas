import { AppError } from "./app-error.js";

export class UnauthorizedError extends AppError {
  constructor() {
    super(401, "UNAUTHORIZED", "Authentication required");
  }
}
