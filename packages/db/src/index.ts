// Public entry point of @minipaas/db.
export { createPrismaClient } from "./client/create-prisma-client.js";
export { checkDatabase } from "./health/check-database.js";
export { uniqueViolationConstraint } from "./errors/prisma-errors.js";
export { recordAuditEvent } from "./audit/record-audit-event.js";
export type { AuditAction, AuditEventInput, AuditMetadata } from "./audit/audit.types.js";
export type { CreatePrismaClientOptions, DatabaseHealth } from "./types/database.types.js";

// Generated client, model types, and enums.
export { Prisma, PrismaClient } from "./generated/prisma/client.js";
export type {
  Application,
  AuditEvent,
  Deployment,
  Job,
  Project,
  User,
} from "./generated/prisma/client.js";
export {
  ApplicationStatus,
  DeploymentErrorCode,
  DeploymentStatus,
  JobKind,
  JobStatus,
  ProjectStatus,
  UserRole,
} from "./generated/prisma/enums.js";
