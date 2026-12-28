import type { PrismaClient } from "@minipaas/db";

export interface HeartbeatInput {
  workerId: string;
  startedAt: Date;
  clusterOk: boolean;
  now: Date;
}

/** The worker's row in `worker_heartbeats`, read by the API's admin overview. */
export interface HeartbeatRepository {
  beat(input: HeartbeatInput): Promise<void>;
  /** Deletes rows of workers last seen before `before`. */
  prune(before: Date): Promise<number>;
}

export function createHeartbeatRepository(prisma: PrismaClient): HeartbeatRepository {
  return {
    async beat({ workerId, startedAt, clusterOk, now }) {
      await prisma.workerHeartbeat.upsert({
        where: { workerId },
        create: { workerId, startedAt, lastSeenAt: now, clusterOk },
        update: { lastSeenAt: now, clusterOk },
      });
    },

    async prune(before) {
      const { count } = await prisma.workerHeartbeat.deleteMany({
        where: { lastSeenAt: { lt: before } },
      });
      return count;
    },
  };
}
