import type { AppLogsDto, AppRuntimeDto, AuditEventDto, PageDto } from "@minipaas/contracts";
import { apiRequest } from "./http";

export const getRuntime = (applicationId: string, signal?: AbortSignal) =>
  apiRequest<AppRuntimeDto>(`/applications/${applicationId}/runtime`, { signal });

export const getLogs = (
  applicationId: string,
  options: { tail: number; previous: boolean },
  signal?: AbortSignal,
) =>
  apiRequest<AppLogsDto>(`/applications/${applicationId}/logs`, {
    query: { tail: options.tail, previous: options.previous },
    signal,
  });

export const listApplicationEvents = (applicationId: string, cursor?: string) =>
  apiRequest<PageDto<AuditEventDto>>(`/applications/${applicationId}/events`, {
    query: { cursor, limit: 30 },
  });

export const listProjectEvents = (projectId: string, cursor?: string) =>
  apiRequest<PageDto<AuditEventDto>>(`/projects/${projectId}/events`, {
    query: { cursor, limit: 30 },
  });
