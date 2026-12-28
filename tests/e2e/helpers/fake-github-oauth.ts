import { createHash, randomBytes } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";

export interface FakeGithubUser {
  id: number;
  login: string;
  name: string | null;
}

export interface FakeGithubOAuth {
  /** Origin to pass as both GITHUB_WEB_URL and GITHUB_API_URL. */
  url: string;
  clientId: string;
  clientSecret: string;
  /** The person who approves the next authorization, as if signed in on github.com. */
  approveAs(login: string): void;
  /** Tokens the API revoked after reading the profile. */
  revoked: string[];
  /** Tokens handed out, in order. */
  issued: string[];
  stop(): Promise<void>;
}

interface PendingCode {
  login: string;
  challenge: string;
  redirectUri: string;
}

/**
 * GitHub's side of "Sign in with GitHub" (ADR 0002): authorize, code exchange with PKCE, the
 * user lookup, token revocation, and the public profile used for invites. It checks what the
 * real GitHub checks: the client secret, the PKCE verifier, the redirect URI, single-use codes.
 */
export async function startFakeGithubOAuth(users: FakeGithubUser[]): Promise<FakeGithubOAuth> {
  const clientId = "Iv23-e2e-client";
  const clientSecret = randomBytes(16).toString("hex");
  const codes = new Map<string, PendingCode>();
  const tokens = new Map<string, FakeGithubUser>();
  const revoked: string[] = [];
  const issued: string[] = [];
  let approver: string | null = null;
  const byLogin = (login: string) =>
    users.find((u) => u.login.toLowerCase() === login.toLowerCase());

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://fake");
    const send = (status: number, body?: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(body === undefined ? undefined : JSON.stringify(body));
    };

    if (req.method === "GET" && url.pathname === "/login/oauth/authorize") {
      const p = url.searchParams;
      if (p.get("client_id") !== clientId || p.get("code_challenge_method") !== "S256") {
        return send(400, { error: "bad authorize request" });
      }
      const user = approver ? byLogin(approver) : undefined;
      if (!user) return send(400, { error: "nobody approves in this test" });
      const code = randomBytes(10).toString("hex");
      codes.set(code, {
        login: user.login,
        challenge: p.get("code_challenge") ?? "",
        redirectUri: p.get("redirect_uri") ?? "",
      });
      const back = new URL(p.get("redirect_uri") ?? "");
      back.searchParams.set("code", code);
      back.searchParams.set("state", p.get("state") ?? "");
      res.writeHead(302, { location: back.toString() });
      return res.end();
    }

    if (req.method === "POST" && url.pathname === "/login/oauth/access_token") {
      const body = JSON.parse((await readBody(req)) || "{}") as Record<string, string>;
      if (body.client_id !== clientId || body.client_secret !== clientSecret) {
        return send(200, { error: "incorrect_client_credentials" });
      }
      const pending = codes.get(body.code ?? "");
      codes.delete(body.code ?? "");
      const verifier = createHash("sha256")
        .update(body.code_verifier ?? "")
        .digest("base64url");
      if (!pending || pending.challenge !== verifier || pending.redirectUri !== body.redirect_uri) {
        return send(200, { error: "bad_verification_code" });
      }
      const token = `gho_e2e_${randomBytes(12).toString("hex")}`;
      tokens.set(token, byLogin(pending.login)!);
      issued.push(token);
      return send(200, { access_token: token, token_type: "bearer", scope: "" });
    }

    if (req.method === "GET" && url.pathname === "/user") {
      const user = tokens.get(bearer(req) ?? "");
      return user ? send(200, user) : send(401, { message: "Bad credentials" });
    }

    if (req.method === "DELETE" && url.pathname === `/applications/${clientId}/token`) {
      const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
      if (req.headers.authorization !== `Basic ${basic}`) return send(401, { message: "Bad" });
      const { access_token: token } = JSON.parse(await readBody(req)) as { access_token: string };
      if (!tokens.delete(token)) return send(404, { message: "Not Found" });
      revoked.push(token);
      return send(204);
    }

    const profile = /^\/users\/([^/]+)$/.exec(url.pathname);
    if (req.method === "GET" && profile) {
      const user = byLogin(decodeURIComponent(profile[1]!));
      return user ? send(200, user) : send(404, { message: "Not Found" });
    }
    send(404, { message: "Not Found" });
  });
  server.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}`,
    clientId,
    clientSecret,
    approveAs: (login) => {
      approver = login;
    },
    revoked,
    issued,
    stop: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

const bearer = (req: IncomingMessage) => /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1];

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.setEncoding("utf8");
    req.on("data", (chunk: string) => (data += chunk));
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}
