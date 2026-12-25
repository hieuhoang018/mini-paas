import { describe, expect, it } from "vitest";
import type { AccountRepository } from "../../src/repositories/account.repository.js";
import { createAuthService } from "../../src/services/auth.service.js";
import type { SessionService } from "../../src/services/session.service.js";
import type { SignInAttempt, SignInResult } from "../../src/types/auth.types.js";
import { fakeOAuth } from "../helpers/fake-oauth.js";

const REDIRECT = "http://localhost:3000/api/v1/auth/github/callback";

function setup(result: SignInResult = { outcome: "signed_in", userId: "u1", via: "identity" }) {
  const oauth = fakeOAuth();
  const attempts: SignInAttempt[] = [];
  const accounts: AccountRepository = { signIn: async (a) => (attempts.push(a), result) };
  const sessions = {
    issue: () => ({
      token: "T".repeat(43),
      session: { tokenHash: new Uint8Array(32), expiresAt: new Date("2027-01-23T00:00:00Z") },
    }),
  } as unknown as SessionService;
  const revokeErrors: unknown[] = [];
  const service = createAuthService({
    oauth: oauth.client,
    accounts,
    sessions,
    redirectUri: REDIRECT,
    bootstrapAdminLogin: "boss",
    onRevokeError: (e) => revokeErrors.push(e),
  });
  return { service, oauth, attempts, revokeErrors };
}

function begin(service: ReturnType<typeof setup>["service"]) {
  const started = service.startGithubSignIn();
  const state = new URL(started.redirectUrl).searchParams.get("state")!;
  return { ...started, state };
}

describe("GitHub sign-in service", () => {
  it("completes: exchanges with the PKCE verifier, revokes the token, and signs in by GitHub id", async () => {
    const { service, oauth, attempts } = setup();
    oauth.willSignIn("code1", { id: 77n, login: "Octo", name: "Octo Cat" });
    const { cookie, state } = begin(service);
    const result = await service.completeGithubSignIn({
      code: "code1",
      state,
      error: undefined,
      pending: cookie,
    });

    expect(result).toEqual({
      ok: true,
      token: "T".repeat(43),
      expiresAt: new Date("2027-01-23T00:00:00Z"),
    });
    expect(oauth.exchanged[0]).toMatchObject({ code: "code1", redirectUri: REDIRECT });
    expect(oauth.revoked).toEqual(["token-for-code1"]);
    expect(attempts[0]).toMatchObject({
      provider: "GITHUB",
      providerUserId: "77",
      login: "Octo",
      name: "Octo Cat",
      bootstrapAdminLogin: "boss",
    });
  });

  it("refuses a missing cookie, a different state, or a missing code", async () => {
    const { service, oauth } = setup();
    const { cookie, state } = begin(service);
    const other = begin(service);
    for (const input of [
      { code: "c", state, pending: undefined },
      { code: "c", state: other.state, pending: cookie },
      { code: undefined, state, pending: cookie },
    ]) {
      expect(await service.completeGithubSignIn({ ...input, error: undefined })).toEqual({
        ok: false,
        reason: "expired",
      });
    }
    expect(oauth.exchanged).toEqual([]);
  });

  it("passes refusals through and maps GitHub failures", async () => {
    const refused = setup({ outcome: "refused", reason: "not_invited" });
    refused.oauth.willSignIn("c", { id: 1n, login: "x", name: null });
    const a = begin(refused.service);
    expect(
      await refused.service.completeGithubSignIn({
        code: "c",
        state: a.state,
        error: undefined,
        pending: a.cookie,
      }),
    ).toEqual({ ok: false, reason: "not_invited" });

    const failing = setup();
    failing.oauth.willSignIn("c", "fail");
    const b = begin(failing.service);
    expect(
      await failing.service.completeGithubSignIn({
        code: "c",
        state: b.state,
        error: undefined,
        pending: b.cookie,
      }),
    ).toEqual({ ok: false, reason: "github" });
  });

  it("still signs in when revoking fails, and reports it", async () => {
    const { service, oauth, revokeErrors } = setup();
    oauth.willSignIn("c", { id: 1n, login: "x", name: null });
    oauth.client.revokeToken = async () => {
      throw new Error("revoke down");
    };
    const { cookie, state } = begin(service);
    expect(
      (await service.completeGithubSignIn({ code: "c", state, error: undefined, pending: cookie }))
        .ok,
    ).toBe(true);
    expect(revokeErrors).toHaveLength(1);
  });

  it("reports a cancelled authorization", async () => {
    const { service } = setup();
    expect(
      await service.completeGithubSignIn({
        code: undefined,
        state: undefined,
        error: "access_denied",
        pending: undefined,
      }),
    ).toEqual({ ok: false, reason: "cancelled" });
  });
});
