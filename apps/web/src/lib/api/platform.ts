import type { ClusterStatusDto, UserDto } from "@minipaas/contracts";
import { apiRequest } from "./http";

export const getMe = () => apiRequest<UserDto>("/me");

export const getClusterStatus = (signal?: AbortSignal) =>
  apiRequest<ClusterStatusDto>("/cluster", { signal });
