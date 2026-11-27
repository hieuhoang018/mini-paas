/** An object with the target name exists but isn't owned by this MiniPaaS project/app. */
export class OwnershipConflictError extends Error {
  constructor(
    readonly kind: string,
    readonly objectName: string,
  ) {
    super(`${kind} ${objectName} exists and is not owned by MiniPaaS`);
    this.name = "OwnershipConflictError";
  }
}
