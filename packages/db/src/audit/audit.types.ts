/** Every audited action. User actions are recorded by the API, outcomes by the worker. */
export type AuditAction =
  | "project.created"
  | "project.deletion_requested"
  | "project.deleted"
  | "project.deletion_failed"
  | "application.created"
  | "application.deletion_requested"
  | "application.deleted"
  | "application.deletion_failed"
  | "application.env_updated"
  | "github.installation_linked"
  | "github.installation_removed"
  | "github.installation_suspended"
  | "github.installation_unsuspended"
  | "build.succeeded"
  | "build.failed"
  | "build.cancelled"
  | "build.not_deployed"
  | "deployment.queued"
  | "deployment.ready"
  | "deployment.failed"
  | "auth.signed_in"
  | "auth.signed_out"
  | "auth.sign_in_refused"
  | "user.invited"
  | "user.invite_revoked"
  | "user.role_changed"
  | "user.disabled"
  | "user.enabled";

/** Small, non-secret details only. */
export type AuditMetadata = Record<string, string | number | boolean | null>;

export interface AuditEventInput {
  action: AuditAction;
  /** Null (or omitted) when the platform acted, e.g. the worker. */
  actorId?: string | null;
  projectId?: string | null;
  applicationId?: string | null;
  deploymentId?: string | null;
  metadata?: AuditMetadata;
}
