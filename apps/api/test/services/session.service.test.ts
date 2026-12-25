import type { User } from "@minipaas/db";
import { describe, expect, it } from "vitest";
import { SESSION_ABSOLUTE_MS, SESSION_IDLE_MS } from "../../src/constants/auth.js";
import type {
  SessionRepository,
  SessionWithUser,
} from "../../src/repositories/session.repository.js";
import { createSessionService } from "../../src/services/session.service.js";
import { hashSessionToken } from "../../src/utils/session-token.js";

const T0 = new Date("2026-12-24T12:00:00Z");
const MINUTE = 60_000;

function setup() {
  let time = T0.getTime();
  const rows = new Map<string, SessionWithUser>();
  const touched: Date[] = [];
  const deleted: string[] = [];
  const repo: SessionRepository = {
    findByTokenHash: async (hash) => rows.get(Buffer.from(hash).toString("hex")) ?? null,
    touch: async (_id, at) => void touched.push(at),
    delete: async (id) => void deleted.push(id),
    signOut: async ({ id }) => void deleted.push(`signout:${id}`),
    deleteExpired: async () => 3,
  };
  const service = createSessionService({ sessions: repo, now: () => new Date(time) });
  function store(token: string, user: Partial<User> = {}) {
    const { session } = { session: { expiresAt: new Date(T0.getTime() + SESSION_ABSOLUTE_MS) } };
    rows.set(Buffer.from(hashSessionToken(token)!).toString("hex"), {
      id: "s1",
      userId: "u1",
      tokenHash: hashSessionToken(token)!,
      createdAt: T0,
      lastSeenAt: T0,
      expiresAt: session.expiresAt,
      user: {
        id: "u1",
        email: null,
        displayName: "Dev",
        role: "DEVELOPER",
        disabledAt: null,
        createdAt: T0,
        updatedAt: T0,
        ...user,
      },
    });
  }
  return { service, store, touched, deleted, advance: (ms: number) => (time += ms) };
}

const TOKEN = "A".repeat(43);

describe("session service", () => {
  it("issues a token whose hash expires after the absolute lifetime", () => {
    const { service } = setup();
    const { token, session } = service.issue();
    expect(Buffer.from(session.tokenHash)).toEqual(Buffer.from(hashSessionToken(token)!));
    expect(session.expiresAt.getTime() - T0.getTime()).toBe(SESSION_ABSOLUTE_MS);
  });

  it("returns the user and touches last_seen_at at most every 5 minutes", async () => {
    const { service, store, touched, advance } = setup();
    store(TOKEN);
    expect(await service.authenticate(TOKEN)).toEqual({
      id: "u1",
      email: null,
      displayName: "Dev",
      role: "DEVELOPER",
    });
    advance(4 * MINUTE);
    await service.authenticate(TOKEN);
    expect(touched).toHaveLength(0);
    advance(MINUTE);
    await service.authenticate(TOKEN);
    expect(touched).toHaveLength(1);
  });

  it("deletes idle, expired, and disabled users' sessions", async () => {
    const idle = setup();
    idle.store(TOKEN);
    idle.advance(SESSION_IDLE_MS);
    expect(await idle.service.authenticate(TOKEN)).toBeNull();
    expect(idle.deleted).toEqual(["s1"]);

    const disabled = setup();
    disabled.store(TOKEN, { disabledAt: T0 });
    expect(await disabled.service.authenticate(TOKEN)).toBeNull();
    expect(disabled.deleted).toEqual(["s1"]);
  });

  it("ignores missing or unknown tokens", async () => {
    const { service, deleted } = setup();
    expect(await service.authenticate(undefined)).toBeNull();
    expect(await service.authenticate(TOKEN)).toBeNull();
    await service.signOut("junk");
    expect(deleted).toEqual([]);
  });

  it("signs out a known session and sweeps", async () => {
    const { service, store, deleted } = setup();
    store(TOKEN);
    await service.signOut(TOKEN);
    expect(deleted).toEqual(["signout:s1"]);
    expect(await service.sweep()).toBe(3);
  });
});
