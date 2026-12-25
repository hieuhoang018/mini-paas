/** A secret variable in the deployment's snapshot can't be decrypted. Carries no values. */
export class SecretsUnavailableError extends Error {
  constructor(
    readonly variable: string,
    readonly reason: "NOT_CONFIGURED" | "MALFORMED" | "UNKNOWN_KEY" | "TAMPERED",
  ) {
    super(`Secret ${variable} can't be decrypted (${reason})`);
    this.name = "SecretsUnavailableError";
  }
}
