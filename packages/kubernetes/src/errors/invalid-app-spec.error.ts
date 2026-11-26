/** Raised when a spec can't produce valid, policy-compliant Kubernetes objects. */
export class InvalidAppSpecError extends Error {
  readonly code = "INVALID_APP_SPEC";

  constructor(
    readonly field: string,
    readonly reason: string,
  ) {
    super(`Invalid ${field}: ${reason}`);
    this.name = "InvalidAppSpecError";
  }
}
