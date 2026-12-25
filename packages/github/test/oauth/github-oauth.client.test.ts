import { describe, expect, it } from "vitest";
import { GithubApiError } from "../../src/errors/github-api.error.js";
import { createGithubOAuthClient } from "../../src/oauth/github-oauth.client.js";
import { empty, fakeFetch, json } from "../helpers/fake-fetch.js";

const WEB = "https://github.test";
const API = "https://api.github.test";
const SECRET = "client-secret-value-123";
const TOKEN = "ghu_user_token_value";

function client(routes: Parameters<typeof fakeFetch>[0]) {
  const fake = fakeFetch(routes);
  const oauth = createGithubOAuthClient({
    clientId: "Iv23client",
    clientSecret: SECRET,
    webUrl: `${WEB}/`,
    apiUrl: API,
    fetch: fake.fetch,
  });
  return { oauth, calls: fake.calls };
}

const failure = async (promise: Promise<unknown>) => {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(GithubApiError);
  return err as GithubApiError;
};

describe("authorizeUrl", () => {
  it("asks for user authorization with state and an S256 challenge", () => {
    const { oauth } = client([]);
    const url = new URL(
      oauth.authorizeUrl({
        state: "st",
        codeChallenge: "ch",
        redirectUri: "http://localhost:3000/api/v1/auth/github/callback",
      }),
    );
    expect(url.origin + url.pathname).toBe(`${WEB}/login/oauth/authorize`);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: "Iv23client",
      redirect_uri: "http://localhost:3000/api/v1/auth/github/callback",
      state: "st",
      code_challenge: "ch",
      code_challenge_method: "S256",
      allow_signup: "false",
    });
  });
});

describe("exchangeCode", () => {
  it("posts the code, verifier, and client credentials and returns the token", async () => {
    const { oauth, calls } = client([
      [
        `POST ${WEB}/login/oauth/access_token`,
        () => json({ access_token: TOKEN, token_type: "bearer" }),
      ],
    ]);
    const token = await oauth.exchangeCode({
      code: "c0de",
      codeVerifier: "ver",
      redirectUri: "http://x/cb",
    });
    expect(token).toBe(TOKEN);
    expect(calls[0]?.headers.accept).toBe("application/json");
    expect(JSON.parse(calls[0]?.body ?? "")).toEqual({
      client_id: "Iv23client",
      client_secret: SECRET,
      code: "c0de",
      code_verifier: "ver",
      redirect_uri: "http://x/cb",
    });
  });

  it("turns a refused code (200 with error) into an error without the code", async () => {
    const { oauth } = client([
      [`POST ${WEB}/login/oauth/access_token`, () => json({ error: "bad_verification_code" })],
    ]);
    const err = await failure(
      oauth.exchangeCode({ code: "secret-code", codeVerifier: "v", redirectUri: "r" }),
    );
    expect(err.code).toBe("GITHUB_BAD_RESPONSE");
    expect(err.message).toContain("bad_verification_code");
    expect(err.message).not.toContain("secret-code");
  });

  it("reports wrong client credentials as unauthorized, without the secret", async () => {
    const { oauth } = client([
      [
        `POST ${WEB}/login/oauth/access_token`,
        () => json({ error: "incorrect_client_credentials" }),
      ],
    ]);
    const err = await failure(
      oauth.exchangeCode({ code: "c", codeVerifier: "v", redirectUri: "r" }),
    );
    expect(err.code).toBe("GITHUB_UNAUTHORIZED");
    expect(err.message).not.toContain(SECRET);
  });

  it("maps network failures to GITHUB_UNAVAILABLE", async () => {
    const { oauth } = client([
      [`POST ${WEB}/login/oauth/access_token`, () => Promise.reject(new Error("ECONNRESET"))],
    ]);
    expect(
      (await failure(oauth.exchangeCode({ code: "c", codeVerifier: "v", redirectUri: "r" }))).code,
    ).toBe("GITHUB_UNAVAILABLE");
  });
});

describe("getAuthenticatedUser", () => {
  it("reads id, login, and name with the user token", async () => {
    const { oauth, calls } = client([
      [`GET ${API}/user`, () => json({ id: 583231, login: "Octocat", name: " The Octocat " })],
    ]);
    expect(await oauth.getAuthenticatedUser(TOKEN)).toEqual({
      id: 583231n,
      login: "Octocat",
      name: "The Octocat",
    });
    expect(calls[0]?.headers.authorization).toBe(`Bearer ${TOKEN}`);
  });

  it("treats an empty name as none and rejects odd logins", async () => {
    const ok = client([[`GET ${API}/user`, () => json({ id: 1, login: "a-b", name: "" })]]);
    expect((await ok.oauth.getAuthenticatedUser(TOKEN)).name).toBeNull();
    const bad = client([[`GET ${API}/user`, () => json({ id: 1, login: "../admin" })]]);
    expect((await failure(bad.oauth.getAuthenticatedUser(TOKEN))).code).toBe("GITHUB_BAD_RESPONSE");
  });

  it("maps a rejected token to GITHUB_UNAUTHORIZED", async () => {
    const { oauth } = client([[`GET ${API}/user`, () => empty(401)]]);
    expect((await failure(oauth.getAuthenticatedUser(TOKEN))).code).toBe("GITHUB_UNAUTHORIZED");
  });
});

describe("revokeToken", () => {
  it("deletes the token with the App's basic credentials", async () => {
    const { oauth, calls } = client([
      [`DELETE ${API}/applications/Iv23client/token`, () => empty(204)],
    ]);
    await oauth.revokeToken(TOKEN);
    expect(calls[0]?.headers.authorization).toBe(
      `Basic ${Buffer.from(`Iv23client:${SECRET}`).toString("base64")}`,
    );
    expect(JSON.parse(calls[0]?.body ?? "")).toEqual({ access_token: TOKEN });
  });

  it("treats an unknown token as already revoked, but reports other failures", async () => {
    await client([[`DELETE ${API}/applications`, () => empty(404)]]).oauth.revokeToken(TOKEN);
    const { oauth } = client([[`DELETE ${API}/applications`, () => empty(500)]]);
    expect((await failure(oauth.revokeToken(TOKEN))).code).toBe("GITHUB_UNAVAILABLE");
  });
});

describe("findUserByLogin", () => {
  it("looks up a public profile anonymously", async () => {
    const { oauth, calls } = client([
      [`GET ${API}/users/octocat`, () => json({ id: 583231, login: "octocat" })],
    ]);
    expect(await oauth.findUserByLogin("octocat")).toEqual({
      id: 583231n,
      login: "octocat",
      name: null,
    });
    expect(calls[0]?.headers.authorization).toBeUndefined();
  });

  it("returns null for unknown users and never calls GitHub for invalid logins", async () => {
    const { oauth, calls } = client([[`GET ${API}/users/ghost-404`, () => empty(404)]]);
    expect(await oauth.findUserByLogin("ghost-404")).toBeNull();
    expect(await oauth.findUserByLogin("bad/login")).toBeNull();
    expect(await oauth.findUserByLogin("-x")).toBeNull();
    expect(calls).toHaveLength(1);
  });

  it("reports rate limiting", async () => {
    const { oauth } = client([
      [`GET ${API}/users/octocat`, () => empty(403, { "x-ratelimit-remaining": "0" })],
    ]);
    expect((await failure(oauth.findUserByLogin("octocat"))).code).toBe("GITHUB_RATE_LIMITED");
  });
});
