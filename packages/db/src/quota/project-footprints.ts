import type { Prisma } from "../generated/prisma/client.js";

type QuotaClient = Pick<Prisma.TransactionClient, "$queryRaw" | "application">;

/** What one app reserves in its namespace while it has pods. */
export interface ResourceFootprint {
  cpuMillicores: number;
  memoryMiB: number;
  replicas: number;
}

export interface ProjectFootprints {
  projectId: string;
  /** The project's other apps that may have pods: every status except NOT_DEPLOYED. */
  others: ResourceFootprint[];
  /** The app's own last-queued settings; null when it has never been deployed. */
  current: ResourceFootprint | null;
}

const footprint = { id: true, cpuMillicores: true, memoryMiB: true, replicas: true } as const;

/**
 * Locks the app's project row and reads what its apps reserve, for the quota check before a
 * deployment is queued (ADR 0004). Taking the project lock first serializes deploys across the
 * project's apps; callers lock the app row after this. Null when the app doesn't exist.
 */
export async function lockProjectFootprints(
  tx: QuotaClient,
  applicationId: string,
): Promise<ProjectFootprints | null> {
  const [project] = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id::text AS id FROM projects
    WHERE id = (SELECT project_id FROM applications WHERE id = ${applicationId}::uuid)
    FOR UPDATE`;
  if (!project) return null;

  const apps = await tx.application.findMany({
    where: { projectId: project.id, status: { not: "NOT_DEPLOYED" } },
    select: footprint,
  });
  const strip = ({ id: _id, ...rest }: (typeof apps)[number]): ResourceFootprint => rest;
  const own = apps.find((app) => app.id === applicationId);
  return {
    projectId: project.id,
    others: apps.filter((app) => app.id !== applicationId).map(strip),
    current: own ? strip(own) : null,
  };
}
