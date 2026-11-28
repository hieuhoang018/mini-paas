import type { Prisma } from "../generated/prisma/client.js";
import type { AuditEventInput } from "./audit.types.js";

type AuditClient = Pick<Prisma.TransactionClient, "auditEvent">;

/**
 * Appends an audit event. Pass the transaction client of the change being audited, so the
 * event is written if and only if the change is.
 */
export async function recordAuditEvent(client: AuditClient, event: AuditEventInput): Promise<void> {
  await client.auditEvent.create({
    data: {
      action: event.action,
      actorId: event.actorId ?? null,
      projectId: event.projectId ?? null,
      applicationId: event.applicationId ?? null,
      deploymentId: event.deploymentId ?? null,
      metadata: event.metadata ?? {},
    },
  });
}
