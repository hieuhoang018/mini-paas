import type { InviteDto, ListDto, UserRole, UserSummaryDto } from "@minipaas/contracts";
import { apiRequest } from "./http";

/** Admin only: everyone else gets 403 ADMIN_ONLY. */
export const listUsers = () => apiRequest<ListDto<UserSummaryDto>>("/users");

export const updateUser = (userId: string, changes: { role?: UserRole; disabled?: boolean }) =>
  apiRequest<UserSummaryDto>(`/users/${userId}`, { method: "PATCH", body: changes });

export const listInvites = () => apiRequest<ListDto<InviteDto>>("/invites");

export const createInvite = (input: { githubLogin: string; role: UserRole }) =>
  apiRequest<InviteDto>("/invites", { method: "POST", body: input });

export const revokeInvite = (inviteId: string) =>
  apiRequest<void>(`/invites/${inviteId}`, { method: "DELETE" });
