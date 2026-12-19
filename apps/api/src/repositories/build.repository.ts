import type { Build, PrismaClient } from "@minipaas/db";
import type { Page, PageRequest } from "../types/pagination.types.js";
import { toPage } from "../utils/to-page.js";

/** Read side of builds (the webhook and the worker write them). */
export interface BuildRepository {
  listByApplication(applicationId: string, page: PageRequest): Promise<Page<Build>>;
}

const NEWEST_FIRST = [{ createdAt: "desc" as const }, { id: "desc" as const }];

export function createBuildRepository(prisma: PrismaClient): BuildRepository {
  return {
    async listByApplication(applicationId, { limit, cursor }) {
      const rows = await prisma.build.findMany({
        where: { applicationId },
        orderBy: NEWEST_FIRST,
        take: limit + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      return toPage(rows, limit);
    },
  };
}
