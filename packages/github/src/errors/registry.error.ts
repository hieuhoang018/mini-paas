/**
 * The registry couldn't be asked (network error, timeout, 5xx, or a malformed answer).
 * Retryable, unlike "not found" or "denied", which are answers.
 */
export class RegistryUnavailableError extends Error {
  override readonly name = "RegistryUnavailableError";
}
