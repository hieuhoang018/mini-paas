/** The key configuration is unusable. Messages name the variable, never a key. */
export class SecretsConfigError extends Error {
  override readonly name = "SecretsConfigError";
}
