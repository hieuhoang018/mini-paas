import type { ApiErrorBody, ValidationIssueDto } from "@minipaas/contracts";

/** Codes the dashboard adds for failures that never reached the API. */
export type ClientErrorCode = "API_UNREACHABLE" | "UNEXPECTED_RESPONSE";

/**
 * An API failure, already in user-safe terms: `message` comes from the API's error body (which
 * never contains internals) or from the dashboard's own wording. Never a stack trace.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly issues: ValidationIssueDto[] = [],
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** Field-level messages keyed by path, e.g. `{ image: "...", "resources.cpuMillicores": "..." }`. */
  fieldErrors(): Record<string, string> {
    return Object.fromEntries(this.issues.map((issue) => [issue.path, issue.message]));
  }
}

export function isApiError(err: unknown): err is ApiError {
  return err instanceof ApiError;
}

function isErrorBody(body: unknown): body is ApiErrorBody {
  if (typeof body !== "object" || body === null) return false;
  const error = (body as { error?: unknown }).error;
  return (
    typeof error === "object" &&
    error !== null &&
    typeof (error as { code?: unknown }).code === "string" &&
    typeof (error as { message?: unknown }).message === "string"
  );
}

/** Builds an ApiError from a non-2xx response body (parsed JSON, or anything else). */
export function apiErrorFromBody(status: number, body: unknown): ApiError {
  if (isErrorBody(body)) {
    const issues = body.error.details?.issues ?? [];
    return new ApiError(status, body.error.code, body.error.message, issues);
  }
  return new ApiError(
    status,
    "UNEXPECTED_RESPONSE",
    `The API answered with an unexpected response (HTTP ${status}).`,
  );
}

export const apiUnreachable = () =>
  new ApiError(
    0,
    "API_UNREACHABLE",
    "Can't reach the MiniPaaS API. Check that it is running (pnpm --filter @minipaas/api dev).",
  );
