import {
  SESSION_ABSOLUTE_MS,
  SESSION_IDLE_MS,
  SESSION_TOUCH_INTERVAL_MS,
} from "../constants/auth.js";
import type { SessionRepository } from "../repositories/session.repository.js";
import type { NewSession } from "../types/auth.types.js";
import type { CurrentUser } from "../types/user.types.js";
import { hashSessionToken, newSessionToken } from "../utils/session-token.js";

export interface SessionService {
  /** A fresh token for the cookie and what to store (hash + absolute expiry). */
  issue(): { token: string; session: NewSession };
  /**
   * The signed-in user for a cookie token, or null. Expired sessions are deleted; disabled
   * users get nothing (their sessions were deleted when disabled, this is a second guard).
   */
  authenticate(token: string | undefined): Promise<CurrentUser | null>;
  /** Deletes the session behind `token` (audited); unknown tokens are ignored. */
  signOut(token: string | undefined): Promise<void>;
  /** Deletes expired sessions; returns how many. */
  sweep(): Promise<number>;
}

export interface SessionServiceDeps {
  sessions: SessionRepository;
  now?: () => Date;
}

export function createSessionService({
  sessions,
  now = () => new Date(),
}: SessionServiceDeps): SessionService {
  async function find(token: string | undefined) {
    const tokenHash = hashSessionToken(token);
    return tokenHash ? sessions.findByTokenHash(tokenHash) : null;
  }

  return {
    issue() {
      const { token, tokenHash } = newSessionToken();
      return {
        token,
        session: { tokenHash, expiresAt: new Date(now().getTime() + SESSION_ABSOLUTE_MS) },
      };
    },

    async authenticate(token) {
      const found = await find(token);
      if (!found) return null;
      const time = now().getTime();
      const idle = time - found.lastSeenAt.getTime() >= SESSION_IDLE_MS;
      if (idle || found.expiresAt.getTime() <= time || found.user.disabledAt) {
        await sessions.delete(found.id);
        return null;
      }
      if (time - found.lastSeenAt.getTime() >= SESSION_TOUCH_INTERVAL_MS) {
        await sessions.touch(found.id, new Date(time));
      }
      const { id, email, displayName, role } = found.user;
      return { id, email, displayName, role };
    },

    async signOut(token) {
      const found = await find(token);
      if (found) await sessions.signOut(found);
    },

    sweep() {
      const at = now();
      return sessions.deleteExpired(at, new Date(at.getTime() - SESSION_IDLE_MS));
    },
  };
}
