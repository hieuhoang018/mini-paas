import type { BuildDto, PageDto } from "@minipaas/contracts";
import { apiRequest } from "./http";

export const listBuilds = (applicationId: string, cursor?: string, limit = 20) =>
  apiRequest<PageDto<BuildDto>>(`/applications/${applicationId}/builds`, {
    query: { cursor, limit },
  });
