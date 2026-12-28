import { describe, expect, it } from "vitest";
import { pgConnectionFromUrl, withDatabase } from "../../src/backup/pg-connection.js";

describe("pgConnectionFromUrl", () => {
  it("splits a URL into libpq variables, decoding the password", () => {
    const c = pgConnectionFromUrl(
      "postgresql://mini:p%40ss@127.0.0.1:5433/minipaas?sslmode=require",
    );
    expect(c).toMatchObject({
      host: "127.0.0.1",
      port: "5433",
      user: "mini",
      database: "minipaas",
    });
    expect(c.env).toEqual({
      PGHOST: "127.0.0.1",
      PGPORT: "5433",
      PGUSER: "mini",
      PGDATABASE: "minipaas",
      PGPASSWORD: "p@ss",
      PGSSLMODE: "require",
    });
  });

  it("defaults the port and leaves out a missing password", () => {
    const c = pgConnectionFromUrl("postgres://mini@db.internal/app");
    expect(c.port).toBe("5432");
    expect(c.env).not.toHaveProperty("PGPASSWORD");
  });

  it("refuses other URLs without echoing them", () => {
    expect(() => pgConnectionFromUrl("mysql://u:secret@h/db")).toThrow(/postgresql:\/\//);
    expect(() => pgConnectionFromUrl("not a url secret")).toThrow(
      "DATABASE_URL is not a valid URL",
    );
    expect(() => pgConnectionFromUrl("postgresql://h:5432")).toThrow(/user, a host/);
  });

  it("points at another database on the same server", () => {
    const c = withDatabase(pgConnectionFromUrl("postgresql://u:p@h/a"), "b");
    expect(c.database).toBe("b");
    expect(c.env.PGDATABASE).toBe("b");
    expect(c.env.PGPASSWORD).toBe("p");
  });
});
