// Public entry point of @minipaas/db.
export { createPrismaClient } from "./client/create-prisma-client.js";
export { checkDatabase } from "./health/check-database.js";
export { uniqueViolationConstraint } from "./errors/prisma-errors.js";
export { recordAuditEvent } from "./audit/record-audit-event.js";
export type { AuditAction, AuditEventInput, AuditMetadata } from "./audit/audit.types.js";
export { envSecretContext, parseEnvSnapshot, type EnvVarSnapshot } from "./env/env-snapshot.js";
export { snapshotEnvVars } from "./env/snapshot-env-vars.js";
export {
  lockProjectFootprints,
  type ProjectFootprints,
  type ResourceFootprint,
} from "./quota/project-footprints.js";
export type { CreatePrismaClientOptions, DatabaseHealth } from "./types/database.types.js";

// Generated client, model types, and enums.
export { Prisma, PrismaClient } from "./generated/prisma/client.js";
export type {
  AppEnvVar,
  Application,
  AuditEvent,
  Build,
  Deployment,
  GithubInstallation,
  Identity,
  Invite,
  Job,
  Project,
  Session,
  User,
  WebhookDelivery,
} from "./generated/prisma/client.js";
export {
  ApplicationSource,
  ApplicationStatus,
  AuthProvider,
  BuildStatus,
  DeploymentErrorCode,
  DeploymentStatus,
  DeploymentTrigger,
  JobKind,
  JobStatus,
  ProjectStatus,
  UserRole,
} from "./generated/prisma/enums.js";
