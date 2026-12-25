import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { SESSION_COOKIE, SIGN_IN_COOKIE } from "../constants/auth.js";
import type { AuthService } from "../services/auth.service.js";
import type { SessionService } from "../services/session.service.js";
import { clearCookie, parseCookies, serializeCookie } from "../utils/cookies.js";
import type { RateLimiter } from "../utils/rate-limiter.js";

export interface AuthRoutesOptions {
  /** Null with dev auth: the GitHub sign-in routes answer 404. */
  github: AuthService | null;
  /** Null with dev auth: sign-out has nothing to end. */
  sessions: SessionService | null;
  dashboardOrigin: string;
  secureCookies: boolean;
  signInLimiter: RateLimiter;
}

const query = (request: FastifyRequest, name: string): string | undefined => {
  const value = (request.query as Record<string, unknown>)[name];
  return typeof value === "string" ? value : undefined;
};

/**
 * Sign-in and sign-out, outside the authenticated scope (ADR 0002). The browser reaches these
 * through the dashboard's /api proxy, so redirects and cookies are on the dashboard origin.
 */
export const authRoutes: FastifyPluginAsync<AuthRoutesOptions> = async (app, options) => {
  const { github, sessions, dashboardOrigin, secureCookies, signInLimiter } = options;

  const failed = (reply: FastifyReply, reason: string) =>
    reply
      .header("set-cookie", clearCookie(SIGN_IN_COOKIE, secureCookies))
      .redirect(`${dashboardOrigin}/sign-in?error=${reason}`, 302);

  if (github) {
    app.get("/auth/github/start", async (request, reply) => {
      if (!signInLimiter.attempt(request.ip)) return failed(reply, "rate_limited");
      const { redirectUrl, cookie, expiresAt } = github.startGithubSignIn();
      const maxAgeSeconds = Math.floor((expiresAt.getTime() - Date.now()) / 1000);
      return reply
        .header("cache-control", "no-store")
        .header(
          "set-cookie",
          serializeCookie(SIGN_IN_COOKIE, cookie, { maxAgeSeconds, secure: secureCookies }),
        )
        .redirect(redirectUrl, 302);
    });

    app.get("/auth/github/callback", async (request, reply) => {
      if (!signInLimiter.attempt(request.ip)) return failed(reply, "rate_limited");
      const result = await github.completeGithubSignIn({
        code: query(request, "code"),
        state: query(request, "state"),
        error: query(request, "error"),
        pending: parseCookies(request.headers.cookie).get(SIGN_IN_COOKIE),
      });
      if (!result.ok) {
        request.log.info({ reason: result.reason }, "sign-in did not complete");
        return failed(reply, result.reason);
      }
      const maxAgeSeconds = Math.floor((result.expiresAt.getTime() - Date.now()) / 1000);
      return reply
        .header("cache-control", "no-store")
        .header("set-cookie", [
          clearCookie(SIGN_IN_COOKIE, secureCookies),
          serializeCookie(SESSION_COOKIE, result.token, { maxAgeSeconds, secure: secureCookies }),
        ])
        .redirect(`${dashboardOrigin}/`, 302);
    });
  }

  // Always succeeds and clears the cookie, so a stale or foreign cookie can't trap a browser.
  app.post("/auth/sign-out", async (request, reply) => {
    if (sessions) await sessions.signOut(parseCookies(request.headers.cookie).get(SESSION_COOKIE));
    return reply.header("set-cookie", clearCookie(SESSION_COOKIE, secureCookies)).code(204).send();
  });
};
