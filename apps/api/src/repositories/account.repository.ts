import {
  recordAuditEvent,
  uniqueViolationConstraint,
  type Prisma,
  type PrismaClient,
} from "@minipaas/db";
import type { SignInAttempt, SignInResult } from "../types/auth.types.js";

export interface AccountRepository {
  /**
   * Applies the sign-in rules of ADR 0002 in one transaction and, if allowed, creates the
   * session. Known identity → that user (unless disabled). Unknown → a pending invite for
   * this provider id, else the bootstrap login while no active admin exists, else refused.
   * Refusals are audited; no user row is created for them.
   */
  signIn(attempt: SignInAttempt): Promise<SignInResult>;
}

/** Serializes bootstrap sign-ins so two can't both become the first admin. */
const BOOTSTRAP_LOCK = 0x6d70_6164; // "mpad"

export function createAccountRepository(prisma: PrismaClient): AccountRepository {
  async function attemptSignIn(
    tx: Prisma.TransactionClient,
    attempt: SignInAttempt,
  ): Promise<SignInResult> {
    const { provider, providerUserId, now } = attempt;
    const login = attempt.login.toLowerCase();
    const audit = { provider, login };

    const identity = await tx.identity.findUnique({
      where: { provider_providerUserId: { provider, providerUserId } },
      include: { user: true },
    });

    if (identity) {
      if (identity.user.disabledAt) {
        await recordAuditEvent(tx, {
          action: "auth.sign_in_refused",
          actorId: identity.userId,
          metadata: { ...audit, reason: "disabled" },
        });
        return { outcome: "refused", reason: "disabled" };
      }
      await tx.identity.update({
        where: { id: identity.id },
        data: { providerLogin: login, lastSignInAt: now },
      });
      if (!identity.user.displayName) {
        await tx.user.update({
          where: { id: identity.userId },
          data: { displayName: attempt.name ?? attempt.login },
        });
      }
      return start(tx, identity.userId, attempt, "identity");
    }

    const invite = await tx.invite.findUnique({
      where: { provider_providerUserId: { provider, providerUserId } },
    });
    if (invite && invite.expiresAt > now) {
      await tx.invite.delete({ where: { id: invite.id } });
      const userId = await createAccount(tx, attempt, invite.role);
      return start(tx, userId, attempt, "invite");
    }

    if (attempt.bootstrapAdminLogin && login === attempt.bootstrapAdminLogin) {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(${BOOTSTRAP_LOCK}::bigint)`;
      const activeAdmins = await tx.user.count({ where: { role: "ADMIN", disabledAt: null } });
      if (activeAdmins === 0) {
        const userId = await createAccount(tx, attempt, "ADMIN");
        return start(tx, userId, attempt, "bootstrap");
      }
    }

    await recordAuditEvent(tx, {
      action: "auth.sign_in_refused",
      metadata: { ...audit, providerUserId, reason: "not_invited" },
    });
    return { outcome: "refused", reason: "not_invited" };
  }

  async function createAccount(
    tx: Prisma.TransactionClient,
    attempt: SignInAttempt,
    role: "ADMIN" | "DEVELOPER",
  ): Promise<string> {
    // Without a GitHub display name, show the login (users have no email from GitHub here).
    const user = await tx.user.create({
      data: { displayName: attempt.name ?? attempt.login, role },
    });
    await tx.identity.create({
      data: {
        userId: user.id,
        provider: attempt.provider,
        providerUserId: attempt.providerUserId,
        providerLogin: attempt.login.toLowerCase(),
        lastSignInAt: attempt.now,
      },
    });
    return user.id;
  }

  async function start(
    tx: Prisma.TransactionClient,
    userId: string,
    attempt: SignInAttempt,
    via: "identity" | "invite" | "bootstrap",
  ): Promise<SignInResult> {
    await tx.session.create({
      data: {
        userId,
        tokenHash: attempt.session.tokenHash,
        createdAt: attempt.now,
        lastSeenAt: attempt.now,
        expiresAt: attempt.session.expiresAt,
      },
    });
    await recordAuditEvent(tx, {
      action: "auth.signed_in",
      actorId: userId,
      metadata: { provider: attempt.provider, login: attempt.login.toLowerCase(), via },
    });
    return { outcome: "signed_in", userId, via };
  }

  return {
    async signIn(attempt) {
      const run = () => prisma.$transaction((tx) => attemptSignIn(tx, attempt));
      try {
        return await run();
      } catch (err) {
        // Two first sign-ins of the same account raced: the other created the identity, so
        // this attempt now takes the "known identity" path.
        if (uniqueViolationConstraint(err) === "identities_provider_provider_user_id_key") {
          return run();
        }
        throw err;
      }
    },
  };
}
