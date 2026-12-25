import { createPkcePair, GithubApiError, type GithubOAuthClient } from "@minipaas/github";
import { SIGN_IN_TTL_MS } from "../constants/auth.js";
import type { AccountRepository } from "../repositories/account.repository.js";
import type { SignInRefusal } from "../types/auth.types.js";
import { createSignedValueCodec, type SignedValueCodec } from "../utils/signed-value.js";
import type { SessionService } from "./session.service.js";
import { randomBytes, timingSafeEqual } from "node:crypto";

/** What the sign-in cookie carries between start and callback. */
interface PendingSignIn {
  state: string;
  verifier: string;
}

const isPendingSignIn = (value: unknown): value is PendingSignIn =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as PendingSignIn).state === "string" &&
  typeof (value as PendingSignIn).verifier === "string";

/** Why a sign-in didn't complete; shown on the dashboard's sign-in page. */
export type SignInFailure = SignInRefusal | "expired" | "cancelled" | "github";

export type SignInCompletion =
  { ok: true; token: string; expiresAt: Date } | { ok: false; reason: SignInFailure };

export interface CallbackInput {
  code: string | undefined;
  state: string | undefined;
  /** GitHub's `error` query parameter (e.g. access_denied when the user cancels). */
  error: string | undefined;
  /** The signed sign-in cookie. */
  pending: string | undefined;
}

export interface AuthService {
  /** The GitHub URL to send the browser to, and the cookie value binding it to this browser. */
  startGithubSignIn(): { redirectUrl: string; cookie: string; expiresAt: Date };
  completeGithubSignIn(input: CallbackInput): Promise<SignInCompletion>;
}

export interface AuthServiceDeps {
  oauth: GithubOAuthClient;
  accounts: AccountRepository;
  sessions: SessionService;
  /** `<dashboard origin>/api/v1/auth/github/callback`, registered on the GitHub App. */
  redirectUri: string;
  bootstrapAdminLogin: string | null;
  /** Revocation failures are logged, not fatal. Never receives the token. */
  onRevokeError?: (error: unknown) => void;
  codec?: SignedValueCodec<PendingSignIn>;
  now?: () => Date;
}

const sameState = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Sign-in with GitHub (ADR 0002): state + PKCE in a signed cookie, the code exchanged for a
 * user token that is used once for `GET /user` and then revoked. The account rules
 * (identity, invite, bootstrap admin) live in the account repository's transaction.
 */
export function createAuthService(deps: AuthServiceDeps): AuthService {
  const now = deps.now ?? (() => new Date());
  const codec = deps.codec ?? createSignedValueCodec(isPendingSignIn);

  async function fetchProfile(code: string, verifier: string) {
    const token = await deps.oauth.exchangeCode({
      code,
      codeVerifier: verifier,
      redirectUri: deps.redirectUri,
    });
    try {
      return await deps.oauth.getAuthenticatedUser(token);
    } finally {
      await deps.oauth.revokeToken(token).catch((err: unknown) => deps.onRevokeError?.(err));
    }
  }

  return {
    startGithubSignIn() {
      const state = randomBytes(32).toString("base64url");
      const { verifier, challenge } = createPkcePair();
      const expiresAt = new Date(now().getTime() + SIGN_IN_TTL_MS);
      return {
        redirectUrl: deps.oauth.authorizeUrl({
          state,
          codeChallenge: challenge,
          redirectUri: deps.redirectUri,
        }),
        cookie: codec.encode({ state, verifier }, expiresAt),
        expiresAt,
      };
    },

    async completeGithubSignIn({ code, state, error, pending }) {
      const expected = codec.decode(pending, now());
      if (error === "access_denied") return { ok: false, reason: "cancelled" };
      if (!expected || !state || !code || !sameState(state, expected.state)) {
        return { ok: false, reason: "expired" };
      }

      let profile;
      try {
        profile = await fetchProfile(code, expected.verifier);
      } catch (err) {
        if (err instanceof GithubApiError) return { ok: false, reason: "github" };
        throw err;
      }

      const { token, session } = deps.sessions.issue();
      const result = await deps.accounts.signIn({
        provider: "GITHUB",
        providerUserId: profile.id.toString(),
        login: profile.login,
        name: profile.name,
        bootstrapAdminLogin: deps.bootstrapAdminLogin,
        session,
        now: now(),
      });
      if (result.outcome === "refused") return { ok: false, reason: result.reason };
      return { ok: true, token, expiresAt: session.expiresAt };
    },
  };
}
