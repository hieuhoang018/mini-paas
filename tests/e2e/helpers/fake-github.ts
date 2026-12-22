import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

export interface FakeRepository {
  id: number;
  fullName: string;
  defaultBranch: string;
  branches: string[];
}

export interface FakeGithubFixture {
  installationId: number;
  account: { login: string; type: "User" | "Organization" };
  repositories: FakeRepository[];
}

export interface FakeGithub {
  /** Origin to pass as GITHUB_API_URL, e.g. http://127.0.0.1:53124. */
  url: string;
  /** "METHOD /path" of every request, for assertions. */
  requests: string[];
  stop(): Promise<void>;
}

/**
 * The few GitHub REST endpoints the API calls (ADR 0001), answering for one installation.
 * Every call must carry a bearer token, like the real API; nothing else is checked.
 */
export async function startFakeGithub(fixture: FakeGithubFixture): Promise<FakeGithub> {
  const requests: string[] = [];
  const server = createServer((req, res) => {
    requests.push(`${req.method} ${req.url}`);
    handle(fixture, req, res);
  });
  server.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    stop: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

function handle(fixture: FakeGithubFixture, req: IncomingMessage, res: ServerResponse): void {
  const send = (status: number, body: unknown) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };
  if (!req.headers.authorization?.startsWith("Bearer ")) return send(401, { message: "Bad creds" });

  const url = new URL(req.url ?? "/", "http://fake");
  const installation = `/app/installations/${fixture.installationId}`;

  if (req.method === "GET" && url.pathname === installation) {
    return send(200, { id: fixture.installationId, account: fixture.account, suspended_at: null });
  }
  if (req.method === "POST" && url.pathname === `${installation}/access_tokens`) {
    const expiresAt = new Date(Date.now() + 60 * 60_000).toISOString();
    return send(201, { token: "fake-installation-token", expires_at: expiresAt });
  }
  if (req.method === "GET" && url.pathname === "/installation/repositories") {
    return send(200, {
      total_count: fixture.repositories.length,
      repositories: fixture.repositories.map((r) => ({
        id: r.id,
        full_name: r.fullName,
        default_branch: r.defaultBranch,
        private: false,
      })),
    });
  }
  const branch = /^\/repos\/([^/]+\/[^/]+)\/branches\/([^/]+)$/.exec(url.pathname);
  if (req.method === "GET" && branch) {
    const repo = fixture.repositories.find((r) => r.fullName === branch[1]);
    const name = decodeURIComponent(branch[2]!);
    if (repo?.branches.includes(name)) return send(200, { name });
  }
  send(404, { message: "Not Found" });
}
