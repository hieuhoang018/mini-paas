import { AppError } from "./app-error.js";

/** Also used for resources owned by someone else, so the API never reveals they exist. */
export class NotFoundError extends AppError {
  constructor(resource: string) {
    super(404, "NOT_FOUND", `${resource} not found`);
  }
}
