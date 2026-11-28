import type { AuditEventWithActor } from "../repositories/audit.repository.js";
import type { AuditEventDto } from "../types/dto.types.js";

export function toAuditEventDto(event: AuditEventWithActor): AuditEventDto {
  return {
    id: event.id,
    action: event.action,
    actor: event.actor,
    projectId: event.projectId,
    applicationId: event.applicationId,
    deploymentId: event.deploymentId,
    metadata: event.metadata,
    createdAt: event.createdAt.toISOString(),
  };
}
