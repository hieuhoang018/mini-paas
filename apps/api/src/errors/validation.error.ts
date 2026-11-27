import { AppError } from "./app-error.js";

export interface FieldIssue {
  path: string;
  message: string;
}

export class ValidationError extends AppError {
  constructor(issues: FieldIssue[], message = "Request validation failed") {
    super(400, "VALIDATION_FAILED", message, { issues });
  }
}
