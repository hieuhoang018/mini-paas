import { describe, expect, it } from "vitest";
import { createGithubAppClient } from "../../src/client/github-app.client.js";
import { GithubApiError } from "../../src/errors/github-api.error.js";
import { empty, fakeFetch, json } from "../helpers/fake-fetch.js";
import { testKeyPair } from "../helpers/keys.js";

const { privateKeyPem } = testKeyPair();
const API = "https://api.github.test";
const TOKEN = "ghs_secret_installation_token";

const tokenRoute = (token = TOKEN): [string, () => Response] => [
  `POST ${API}/app/installations/51234567/access_tokens`,
  () => json({ token, expires_at: "2099-01-01T00:00:00Z" }, 201),
];

function client(routes: Parameters<typeof fakeFetch>[0]) {
  const fake = fakeFetch(routes);
  const github = createGithubAppClient({
    appId: "123456",
    privateKeyPem,
    baseUrl: `${API}/`,
    fetch: fake.fetch,
  });
  return { github, calls: fake.calls };
}

const repo = (id: number, name: string) => ({
  id,
  full_name: `octo/${name}`,
  default_branch: "main",
  private: false,
});

describe("getInstallation", () => {
  it("calls GitHub as the App with standard headers", async () => {
    const { github, calls } = client([
      [
        `GET ${API}/app/installations/51234567`,
        () =>
          json({ id: 51_234_567, account: { login: "octo", type: "User" }, suspended_at: null }),
      ],
    ]);
    expect(await github.getInstallation(51_234_567n)).toEqual({
      id: 51_234_567n,
      account: { login: "octo", type: "User" },
      suspendedAt: null,
    });
    expect(calls[0]?.headers).toMatchObject({
      accept: "application/vnd.github+json",
      "user-agent": "minipaas",
      "x-github-api-version": "2022-11-28",
    });
    expect(calls[0]?.headers.authorization).toMatch(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
  });

  it("returns null for an unknown installation", async () => {
    const { github } = client([[`GET ${API}/app/installations/`, () => empty(404)]]);
    expect(await github.getInstallation(51_234_567n)).toBeNull();
  });
});

describe("listInstallationRepositories", () => {
  it("pages through repositories with one installation token, sorted by name", async () => {
    const page1 = Array.from({ length: 100 }, (_, i) =>
      repo(i + 10, `r${String(i).padStart(3, "0")}`),
    );
    const { github, calls } = client([
      tokenRoute(),
      [
        `GET ${API}/installation/repositories?per_page=100&page=1`,
        () => json({ total_count: 101, repositories: page1 }),
      ],
      [
        `GET ${API}/installation/repositories?per_page=100&page=2`,
        () => json({ total_count: 101, repositories: [repo(1, "aaa")] }),
      ],
    ]);

    const repos = await github.listInstallationRepositories(51_234_567n);
    expect(repos).toHaveLength(101);
    expect(repos[0]).toEqual({
      id: 1n,
      fullName: "octo/aaa",
      defaultBranch: "main",
      private: false,
    });
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);
    expect(calls.filter((c) => c.method === "GET").map((c) => c.headers.authorization)).toEqual([
      `Bearer ${TOKEN}`,
      `Bearer ${TOKEN}`,
    ]);
  });

  it("mints a new token after GitHub rejects the cached one", async () => {
    let first = true;
    let minted = 0;
    const { github } = client([
      [
        `POST ${API}/app/installations/51234567/access_tokens`,
        () => json({ token: `ghs_${(minted += 1)}`, expires_at: "2099-01-01T00:00:00Z" }, 201),
      ],
      [
        `GET ${API}/installation/repositories`,
        () => {
          if (first) {
            first = false;
            return empty(401);
          }
          return json({ total_count: 0, repositories: [] });
        },
      ],
    ]);
    await expect(github.listInstallationRepositories(51_234_567n)).rejects.toMatchObject({
      code: "GITHUB_UNAUTHORIZED",
    });
    await expect(github.listInstallationRepositories(51_234_567n)).resolves.toEqual([]);
    expect(minted).toBe(2);
  });
});

describe("branchExists", () => {
  it("checks the branch with an encoded name", async () => {
    const { github, calls } = client([
      tokenRoute(),
      [`GET ${API}/repos/octo/hello/branches/release%2F1.0`, () => json({ name: "release/1.0" })],
      [`GET ${API}/repos/octo/hello/branches/nope`, () => empty(404)],
    ]);
    expect(await github.branchExists(51_234_567n, "octo/hello", "release/1.0")).toBe(true);
    expect(await github.branchExists(51_234_567n, "octo/hello", "nope")).toBe(false);
    expect(calls.at(-1)?.url).toBe(`${API}/repos/octo/hello/branches/nope`);
  });

  it("answers false for an invalid repository name without calling GitHub", async () => {
    const { github, calls } = client([]);
    expect(await github.branchExists(51_234_567n, "../../app/installations", "main")).toBe(false);
    expect(await github.branchExists(51_234_567n, "octo/..", "main")).toBe(false);
    expect(await github.branchExists(51_234_567n, "octo/hello", "")).toBe(false);
    expect(await github.branchExists(51_234_567n, "octo/hello", "..")).toBe(false);
    expect(calls).toEqual([]);
  });
});

describe("errors", () => {
  it.each([
    [empty(403, { "x-ratelimit-remaining": "0" }), "GITHUB_RATE_LIMITED"],
    [empty(403), "GITHUB_FORBIDDEN"],
    [empty(502), "GITHUB_UNAVAILABLE"],
    [json({ unexpected: true }), "GITHUB_BAD_RESPONSE"],
  ])("maps the answer to a stable code", async (response, code) => {
    const { github } = client([[`GET ${API}/app/installations/`, () => response]]);
    await expect(github.getInstallation(1n)).rejects.toMatchObject({ code });
  });

  it("maps a network failure and never puts tokens in messages", async () => {
    const { github } = client([
      tokenRoute(),
      [
        `GET ${API}/installation/repositories`,
        () => {
          throw new TypeError(`fetch failed for ${TOKEN}`);
        },
      ],
    ]);
    const error = await github.listInstallationRepositories(51_234_567n).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GithubApiError);
    expect(error).toMatchObject({ code: "GITHUB_UNAVAILABLE", status: null });
    expect(String((error as Error).message)).not.toContain(TOKEN);
    expect((error as Error).message).toBe(
      "GitHub GET /installation/repositories could not be sent",
    );
  });
});
