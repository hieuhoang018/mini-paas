import {
  GITHUB_API_URL,
  GITHUB_API_VERSION,
  GITHUB_WEB_URL,
  REQUEST_TIMEOUT_MS,
  USER_AGENT,
} from "../constants/github.constants.js";
import { GithubApiError, githubErrorCode } from "../errors/github-api.error.js";
import type { FetchLike } from "../types/github.types.js";
import type { GithubOAuthClient, GithubUserProfile } from "../types/oauth.types.js";
import { toGithubId } from "../utils/ids.js";
import { isGithubLogin } from "../utils/names.js";
import { githubUserResponse, tokenExchangeResponse } from "./oauth-response.schemas.js";

export interface GithubOAuthClientOptions {
  /** The App's client id (`Iv1...` / `Iv23...`), public. */
  clientId: string;
  /** The App's client secret. Never logged or echoed. */
  clientSecret: string;
  /** Default https://github.com (authorize + token exchange). */
  webUrl?: string;
  /** Default https://api.github.com (user lookup, token revocation). */
  apiUrl?: string;
  fetch?: FetchLike;
}

interface Call {
  method: "GET" | "POST" | "DELETE";
  url: string;
  /** For errors and logs: never contains tokens or codes. */
  label: string;
  headers: Record<string, string>;
  body?: string;
}

/**
 * Sign-in with GitHub through the App's user authorization (ADR 0002). The user token is
 * only passed through: callers read the profile, then revoke it. Errors are GithubApiError
 * with the route only, never tokens, codes, or response bodies.
 */
export function createGithubOAuthClient(options: GithubOAuthClientOptions): GithubOAuthClient {
  const webUrl = (options.webUrl ?? GITHUB_WEB_URL).replace(/\/+$/, "");
  const apiUrl = (options.apiUrl ?? GITHUB_API_URL).replace(/\/+$/, "");
  const fetchFn = options.fetch ?? fetch;
  const basic = `Basic ${Buffer.from(`${options.clientId}:${options.clientSecret}`).toString("base64")}`;
  const apiHeaders = {
    accept: "application/vnd.github+json",
    "user-agent": USER_AGENT,
    "x-github-api-version": GITHUB_API_VERSION,
  };

  async function send({ method, url, label, headers, body }: Call): Promise<Response> {
    try {
      return await fetchFn(url, {
        method,
        headers,
        ...(body === undefined ? {} : { body }),
        redirect: "error",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new GithubApiError("GITHUB_UNAVAILABLE", null, `GitHub ${label} could not be sent`);
    }
  }

  async function fail(response: Response, label: string): Promise<never> {
    await response.body?.cancel();
    const rateLimited = response.headers.get("x-ratelimit-remaining") === "0";
    throw new GithubApiError(
      githubErrorCode(response.status, rateLimited),
      response.status,
      `GitHub ${label} failed with ${response.status}`,
    );
  }

  async function readJson(response: Response, label: string): Promise<unknown> {
    try {
      return await response.json();
    } catch {
      throw new GithubApiError(
        "GITHUB_BAD_RESPONSE",
        response.status,
        `GitHub ${label} returned bad JSON`,
      );
    }
  }

  function toProfile(body: unknown, label: string): GithubUserProfile {
    const parsed = githubUserResponse.safeParse(body);
    if (!parsed.success || !isGithubLogin(parsed.data.login)) {
      throw new GithubApiError("GITHUB_BAD_RESPONSE", 200, `GitHub ${label}: unexpected shape`);
    }
    const name = parsed.data.name?.trim();
    return { id: toGithubId(parsed.data.id), login: parsed.data.login, name: name || null };
  }

  return {
    authorizeUrl({ state, codeChallenge, redirectUri }) {
      const url = new URL(`${webUrl}/login/oauth/authorize`);
      url.searchParams.set("client_id", options.clientId);
      url.searchParams.set("redirect_uri", redirectUri);
      url.searchParams.set("state", state);
      url.searchParams.set("code_challenge", codeChallenge);
      url.searchParams.set("code_challenge_method", "S256");
      // No account picker shortcut: GitHub shows who is signing in.
      url.searchParams.set("allow_signup", "false");
      return url.toString();
    },

    async exchangeCode({ code, codeVerifier, redirectUri }) {
      const label = "POST /login/oauth/access_token";
      const response = await send({
        method: "POST",
        url: `${webUrl}/login/oauth/access_token`,
        label,
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          "user-agent": USER_AGENT,
        },
        body: JSON.stringify({
          client_id: options.clientId,
          client_secret: options.clientSecret,
          code,
          code_verifier: codeVerifier,
          redirect_uri: redirectUri,
        }),
      });
      if (!response.ok) return fail(response, label);
      const parsed = tokenExchangeResponse.safeParse(await readJson(response, label));
      if (!parsed.success) {
        throw new GithubApiError("GITHUB_BAD_RESPONSE", 200, `GitHub ${label}: unexpected shape`);
      }
      // e.g. bad_verification_code (expired or reused code), incorrect_client_credentials.
      if ("error" in parsed.data) {
        const code =
          parsed.data.error === "incorrect_client_credentials"
            ? "GITHUB_UNAUTHORIZED"
            : "GITHUB_BAD_RESPONSE";
        throw new GithubApiError(
          code,
          200,
          `GitHub ${label} refused the code (${parsed.data.error.slice(0, 64)})`,
        );
      }
      return parsed.data.access_token;
    },

    async getAuthenticatedUser(accessToken) {
      const label = "GET /user";
      const response = await send({
        method: "GET",
        url: `${apiUrl}/user`,
        label,
        headers: { ...apiHeaders, authorization: `Bearer ${accessToken}` },
      });
      if (!response.ok) return fail(response, label);
      return toProfile(await readJson(response, label), label);
    },

    async revokeToken(accessToken) {
      const label = "DELETE /applications/{client_id}/token";
      const response = await send({
        method: "DELETE",
        url: `${apiUrl}/applications/${encodeURIComponent(options.clientId)}/token`,
        label,
        headers: { ...apiHeaders, authorization: basic, "content-type": "application/json" },
        body: JSON.stringify({ access_token: accessToken }),
      });
      // 404: already revoked or expired, which is the goal anyway.
      if (response.status === 404) {
        await response.body?.cancel();
        return;
      }
      if (!response.ok) return fail(response, label);
      await response.body?.cancel();
    },

    async findUserByLogin(login) {
      if (!isGithubLogin(login)) return null;
      const label = "GET /users/{login}";
      // Anonymous: public profile only (60 requests/hour per address, plenty for invites).
      const response = await send({
        method: "GET",
        url: `${apiUrl}/users/${encodeURIComponent(login)}`,
        label,
        headers: apiHeaders,
      });
      if (response.status === 404) {
        await response.body?.cancel();
        return null;
      }
      if (!response.ok) return fail(response, label);
      return toProfile(await readJson(response, label), label);
    },
  };
}
