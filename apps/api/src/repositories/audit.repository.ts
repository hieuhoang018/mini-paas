import type { AuditEvent, PrismaClient } from "@minipaas/db";
import type { Page, PageRequest } from "../types/pagination.types.js";
import { toPage } from "../utils/to-page.js";

export type AuditActor = { id: string; email: string | null; displayName: string | null };
export type AuditEventWithActor = AuditEvent & { actor: AuditActor | null };

/** Read side of the audit trail (events are written by the repositories that make changes). */
export interface AuditRepository {
  listByProject(projectId: string, page: PageRequest): Promise<Page<AuditEventWithActor>>;
  listByApplication(applicationId: string, page: PageRequest): Promise<Page<AuditEventWithActor>>;
}

const NEWEST_FIRST = [{ createdAt: "desc" as const }, { id: "desc" as const }];
const withActor = { actor: { select: { id: true, email: true, displayName: true } } };

export function createAuditRepository(prisma: PrismaClient): AuditRepository {
  async function list(
    where: { projectId: string } | { applicationId: string },
    { limit, cursor }: PageRequest,
  ) {
    const rows = await prisma.auditEvent.findMany({
      where,
      orderBy: NEWEST_FIRST,
      include: withActor,
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    return toPage(rows, limit);
  }

  return {
    listByProject: (projectId, page) => list({ projectId }, page),
    listByApplication: (applicationId, page) => list({ applicationId }, page),
  };
}
