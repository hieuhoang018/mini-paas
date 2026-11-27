/** Wraps a failure applying one object, so classification knows which kind failed. */
export class KubernetesApplyError extends Error {
  constructor(
    readonly kind: string,
    override readonly cause: unknown,
  ) {
    super(`Failed to apply ${kind}`);
    this.name = "KubernetesApplyError";
  }
}
