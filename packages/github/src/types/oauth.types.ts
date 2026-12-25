import type { GithubId } from "./github.types.js";

/** Who signed in, as GitHub reports it. `login` keeps GitHub's casing. */
export interface GithubUserProfile {
  id: GithubId;
  login: string;
  name: string | null;
}

/** GitHub App user authorization (OAuth web flow with PKCE). Implemented by createGithubOAuthClient. */
export interface GithubOAuthClient {
  /** Where to send the browser to start sign-in. */
  authorizeUrl(input: { state: string; codeChallenge: string; redirectUri: string }): string;
  /** Trades the callback `code` for a user access token. Throws GithubApiError when refused. */
  exchangeCode(input: { code: string; codeVerifier: string; redirectUri: string }): Promise<string>;
  getAuthenticatedUser(accessToken: string): Promise<GithubUserProfile>;
  /** Revokes a user token; an already invalid token counts as revoked. */
  revokeToken(accessToken: string): Promise<void>;
  /** Public profile by username, or null when no such user exists. */
  findUserByLogin(login: string): Promise<GithubUserProfile | null>;
}
