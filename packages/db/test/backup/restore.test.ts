import { describe, expect, it } from "vitest";
import { pgConnectionFromUrl } from "../../src/backup/pg-connection.js";
import type { Postgres } from "../../src/backup/postgres.js";
import { restoreBackup } from "../../src/backup/restore.js";
import type { PgConnection } from "../../src/types/backup.types.js";

const source = pgConnectionFromUrl("postgresql://u:p@127.0.0.1/minipaas");
const now = new Date("2026-12-28T12:05:01Z");

/** Records each statement with the database it ran on. */
function fakePg(answers: { exists?: string; others?: string; failRestore?: boolean } = {}) {
  const calls: string[] = [];
  const pg: Postgres = {
    async sql(c: PgConnection, statement: string) {
      calls.push(`${c.database}: ${statement}`);
      if (statement.includes("FROM pg_database")) return answers.exists ?? "0";
      if (statement.includes("pg_stat_activity")) return answers.others ?? "0";
      return "";
    },
    async restore(c: PgConnection) {
      calls.push(`restore into ${c.database}`);
      if (answers.failRestore) throw new Error("pg_restore failed (exit 1)");
    },
    dump: async () => undefined,
    listEntries: async () => 1,
  };
  return { pg, calls };
}

const into = (database: string) => ({ kind: "new" as const, database });

describe("restoreBackup", () => {
  it("creates a new database and restores into it", async () => {
    const { pg, calls } = fakePg();
    expect(await restoreBackup(pg, source, "b", into("scratch"), now)).toEqual({
      database: "scratch",
      previous: null,
    });
    expect(calls).toEqual([
      "minipaas: SELECT count(*) FROM pg_database WHERE datname = 'scratch'",
      'minipaas: CREATE DATABASE "scratch"',
      "restore into scratch",
    ]);
  });

  it("refuses an existing database or the source itself", async () => {
    await expect(
      restoreBackup(fakePg({ exists: "1" }).pg, source, "b", into("x"), now),
    ).rejects.toThrow('The database "x" already exists');
    await expect(restoreBackup(fakePg().pg, source, "b", into("minipaas"), now)).rejects.toThrow(
      /not minipaas itself/,
    );
  });

  it("drops the half-restored database when the restore fails", async () => {
    const { pg, calls } = fakePg({ failRestore: true });
    await expect(restoreBackup(pg, source, "b", into("scratch"), now)).rejects.toThrow(
      "pg_restore failed",
    );
    expect(calls.at(-1)).toBe('minipaas: DROP DATABASE IF EXISTS "scratch"');
  });

  it("replaces only with --yes and no other connections", async () => {
    const replace = { kind: "replace" as const, confirmed: true };
    await expect(
      restoreBackup(fakePg().pg, source, "b", { ...replace, confirmed: false }, now),
    ).rejects.toThrow(/add --yes/);
    await expect(
      restoreBackup(fakePg({ others: "2" }).pg, source, "b", replace, now),
    ).rejects.toThrow('2 other connection(s) use "minipaas". Stop the API and worker first.');
  });

  it("restores beside the live database, then swaps names and keeps the old one", async () => {
    const { pg, calls } = fakePg();
    const result = await restoreBackup(pg, source, "b", { kind: "replace", confirmed: true }, now);
    expect(result).toEqual({ database: "minipaas", previous: "minipaas_before_20261228t120501z" });
    expect(calls.slice(1)).toEqual([
      "minipaas: SELECT count(*) FROM pg_database WHERE datname = 'minipaas_restore_20261228t120501z'",
      'minipaas: CREATE DATABASE "minipaas_restore_20261228t120501z"',
      "restore into minipaas_restore_20261228t120501z",
      'postgres: ALTER DATABASE "minipaas" RENAME TO "minipaas_before_20261228t120501z"; ' +
        'ALTER DATABASE "minipaas_restore_20261228t120501z" RENAME TO "minipaas";',
    ]);
    expect(calls.some((c) => c.includes("DROP"))).toBe(false);
  });
});
