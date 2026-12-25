import type { InviteDto, UserSummaryDto } from "@minipaas/contracts";
import type { InviteWithInviter } from "../repositories/invite.repository.js";
import type { UserWithIdentities } from "../repositories/user.repository.js";
import { userLabel } from "../utils/user-label.js";

export function toUserSummaryDto(user: UserWithIdentities): UserSummaryDto {
  const github = user.identities.find((identity) => identity.provider === "GITHUB");
  const lastSignIn = user.identities
    .map((identity) => identity.lastSignInAt)
    .filter((at): at is Date => at !== null)
    .sort((a, b) => b.getTime() - a.getTime())[0];
  return {
    id: user.id,
    name: userLabel(user),
    email: user.email,
    role: user.role,
    githubLogin: github?.providerLogin ?? null,
    disabled: user.disabledAt !== null,
    createdAt: user.createdAt.toISOString(),
    lastSignInAt: lastSignIn?.toISOString() ?? null,
  };
}

export function toInviteDto(invite: InviteWithInviter): InviteDto {
  return {
    id: invite.id,
    githubLogin: invite.providerLogin,
    role: invite.role,
    invitedBy: { id: invite.invitedBy.id, name: userLabel(invite.invitedBy) },
    createdAt: invite.createdAt.toISOString(),
    expiresAt: invite.expiresAt.toISOString(),
  };
}
