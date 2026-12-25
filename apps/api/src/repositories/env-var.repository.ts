import { recordAuditEvent, type PrismaClient } from "@minipaas/db";
import { ConflictError } from "../errors/conflict.error.js";
import type { EnvChangePlan, StoredEnvVar } from "../types/env-var.types.js";

export interface ReplaceEnvVarsInput {
  applicationId: string;
  projectId: string;
  actorId: string;
  /** Called with the rows as stored, under the app's row lock; returns what to change. */
  plan: (existing: StoredEnvVar[]) => EnvChangePlan;
}

export interface EnvVarRepository {
  list(applicationId: string): Promise<StoredEnvVar[]>;
  /** Applies the plan atomically and audits it (names only). Returns the new set. */
  replace(input: ReplaceEnvVarsInput): Promise<StoredEnvVar[]>;
}

const columns = { name: true, secret: true, value: true, encryptedValue: true, updatedAt: true };
const byName = { name: "asc" as const };
/** Sorted and comma-separated: audit metadata holds plain values only. */
const names = (list: string[]) => [...list].sort().join(",");

export function createEnvVarRepository(prisma: PrismaClient): EnvVarRepository {
  return {
    list: (applicationId) =>
      prisma.appEnvVar.findMany({ where: { applicationId }, select: columns, orderBy: byName }),

    replace: ({ applicationId, projectId, actorId, plan }) =>
      prisma.$transaction(async (tx) => {
        // Serializes concurrent edits (and a deploy snapshotting them) for the same app.
        const [locked] = await tx.$queryRaw<Array<{ status: string }>>`
          SELECT status::text AS status FROM applications WHERE id = ${applicationId}::uuid FOR UPDATE`;
        if (locked?.status === "DELETING") {
          throw new ConflictError("APPLICATION_DELETING", "This app is being deleted");
        }
        const existing = await tx.appEnvVar.findMany({
          where: { applicationId },
          select: columns,
          orderBy: byName,
        });
        const change = plan(existing);

        if (change.remove.length > 0) {
          await tx.appEnvVar.deleteMany({ where: { applicationId, name: { in: change.remove } } });
        }
        for (const row of change.upsert) {
          await tx.appEnvVar.upsert({
            where: { applicationId_name: { applicationId, name: row.name } },
            create: { applicationId, ...row },
            update: row,
          });
        }
        const { added, updated, removed } = change.audit;
        if (added.length + updated.length + removed.length > 0) {
          await recordAuditEvent(tx, {
            action: "application.env_updated",
            actorId,
            projectId,
            applicationId,
            metadata: { added: names(added), updated: names(updated), removed: names(removed) },
          });
        }
        return tx.appEnvVar.findMany({
          where: { applicationId },
          select: columns,
          orderBy: byName,
        });
      }),
  };
}
