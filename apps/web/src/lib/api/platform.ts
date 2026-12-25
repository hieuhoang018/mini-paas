import type { ClusterStatusDto, MeDto } from "@minipaas/contracts";
import { apiRequest } from "./http";

export const getMe = () => apiRequest<MeDto>("/me");

export const getClusterStatus = (signal?: AbortSignal) =>
  apiRequest<ClusterStatusDto>("/cluster", { signal });
