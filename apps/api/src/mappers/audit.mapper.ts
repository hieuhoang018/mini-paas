import type { AuditEventWithActor } from "../repositories/audit.repository.js";
import type { AuditEventDto } from "@minipaas/contracts";
import { userLabel } from "../utils/user-label.js";

export function toAuditEventDto(event: AuditEventWithActor): AuditEventDto {
  return {
    id: event.id,
    action: event.action,
    actor: event.actor ? { id: event.actor.id, name: userLabel(event.actor) } : null,
    projectId: event.projectId,
    applicationId: event.applicationId,
    deploymentId: event.deploymentId,
    metadata: event.metadata,
    createdAt: event.createdAt.toISOString(),
  };
}
