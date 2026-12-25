import { GithubApiError, type GithubOAuthClient, type GithubUserProfile } from "@minipaas/github";

/**
 * In-memory GitHub OAuth: each `code` maps to a profile (or a failure). Records exchanges and
 * revocations, so tests can check the token is used once and revoked.
 */
export function fakeOAuth() {
  const profiles = new Map<string, GithubUserProfile | "fail">();
  const publicUsers = new Map<string, GithubUserProfile>();
  const exchanged: Array<{ code: string; codeVerifier: string; redirectUri: string }> = [];
  const revoked: string[] = [];
  let lastAuthorize: URLSearchParams | null = null;

  const client: GithubOAuthClient = {
    authorizeUrl(input) {
      const url = new URL("https://github.test/login/oauth/authorize");
      url.searchParams.set("state", input.state);
      url.searchParams.set("code_challenge", input.codeChallenge);
      url.searchParams.set("redirect_uri", input.redirectUri);
      lastAuthorize = url.searchParams;
      return url.toString();
    },
    async exchangeCode(input) {
      exchanged.push(input);
      const profile = profiles.get(input.code);
      if (!profile || profile === "fail") {
        throw new GithubApiError("GITHUB_BAD_RESPONSE", 200, "GitHub refused the code");
      }
      return `token-for-${input.code}`;
    },
    async getAuthenticatedUser(token) {
      const profile = profiles.get(token.replace("token-for-", ""));
      if (!profile || profile === "fail") throw new GithubApiError("GITHUB_UNAUTHORIZED", 401, "x");
      return profile;
    },
    async revokeToken(token) {
      revoked.push(token);
    },
    async findUserByLogin(login) {
      return publicUsers.get(login.toLowerCase()) ?? null;
    },
  };

  return {
    client,
    exchanged,
    revoked,
    /** The next callback with `code` signs in as `profile`. */
    willSignIn(code: string, profile: GithubUserProfile | "fail") {
      profiles.set(code, profile);
    },
    addPublicUser(profile: GithubUserProfile) {
      publicUsers.set(profile.login.toLowerCase(), profile);
    },
    lastAuthorize: () => lastAuthorize,
  };
}
