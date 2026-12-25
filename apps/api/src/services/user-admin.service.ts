import type { UserRole } from "@minipaas/db";
import { GithubApiError, type GithubOAuthClient } from "@minipaas/github";
import { INVITE_TTL_MS } from "../constants/auth.js";
import { BadRequestError } from "../errors/bad-request.error.js";
import { ForbiddenError } from "../errors/forbidden.error.js";
import { NotFoundError } from "../errors/not-found.error.js";
import { ServiceUnavailableError } from "../errors/service-unavailable.error.js";
import { UpstreamError } from "../errors/upstream.error.js";
import type { InviteRepository, InviteWithInviter } from "../repositories/invite.repository.js";
import type { UserRepository, UserWithIdentities } from "../repositories/user.repository.js";
import type { CurrentUser } from "../types/user.types.js";
import { assertAdmin } from "../utils/access.js";

export interface UserChanges {
  role?: UserRole | undefined;
  disabled?: boolean | undefined;
}

/** Admin-only management of users and invites (ADR 0002). */
export interface UserAdminService {
  listUsers(actor: CurrentUser): Promise<UserWithIdentities[]>;
  /** Role change and/or disable/enable. Admins can't change themselves (no self-lockout). */
  updateUser(actor: CurrentUser, userId: string, changes: UserChanges): Promise<UserWithIdentities>;
  listInvites(actor: CurrentUser): Promise<InviteWithInviter[]>;
  /** Resolves the GitHub login to GitHub's user id now, so a later rename can't redirect it. */
  invite(
    actor: CurrentUser,
    input: { githubLogin: string; role: UserRole },
  ): Promise<InviteWithInviter>;
  revokeInvite(actor: CurrentUser, inviteId: string): Promise<void>;
}

export interface UserAdminServiceDeps {
  users: UserRepository;
  invites: InviteRepository;
  /** Null without GitHub sign-in settings: inviting answers 503. */
  githubUsers: Pick<GithubOAuthClient, "findUserByLogin"> | null;
  now?: () => Date;
}

export function createUserAdminService({
  users,
  invites,
  githubUsers,
  now = () => new Date(),
}: UserAdminServiceDeps): UserAdminService {
  return {
    async listUsers(actor) {
      assertAdmin(actor);
      return users.list();
    },

    async updateUser(actor, userId, changes) {
      assertAdmin(actor);
      if (userId === actor.id) {
        throw new ForbiddenError("CANNOT_CHANGE_SELF", "Ask another admin to change your account");
      }
      let user = await users.findById(userId);
      if (!user) throw new NotFoundError("User");
      if (changes.role !== undefined) user = await users.changeRole(userId, changes.role, actor.id);
      if (changes.disabled !== undefined) {
        user = await users.setDisabled(userId, changes.disabled, actor.id, now());
      }
      return user;
    },

    async listInvites(actor) {
      assertAdmin(actor);
      return invites.listPending(now());
    },

    async invite(actor, { githubLogin, role }) {
      assertAdmin(actor);
      if (!githubUsers) {
        throw new ServiceUnavailableError(
          "SIGN_IN_NOT_CONFIGURED",
          "Invites need GitHub sign-in (AUTH_MODE=github, see docs/auth.md)",
        );
      }
      let profile;
      try {
        profile = await githubUsers.findUserByLogin(githubLogin);
      } catch (err) {
        if (err instanceof GithubApiError) throw new UpstreamError(err.code);
        throw err;
      }
      if (!profile) {
        throw new BadRequestError(
          "GITHUB_USER_NOT_FOUND",
          `GitHub has no user named ${githubLogin}`,
        );
      }
      const at = now();
      return invites.create(
        {
          provider: "GITHUB",
          providerUserId: profile.id.toString(),
          login: profile.login.toLowerCase(),
          role,
          invitedById: actor.id,
          expiresAt: new Date(at.getTime() + INVITE_TTL_MS),
        },
        at,
      );
    },

    async revokeInvite(actor, inviteId) {
      assertAdmin(actor);
      if (!(await invites.revoke(inviteId, actor.id))) throw new NotFoundError("Invite");
    },
  };
}
