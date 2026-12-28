import { describe, expect, it } from "vitest";
import { pgConnectionFromUrl } from "../../src/backup/pg-connection.js";
import { pgToolCommand } from "../../src/backup/pg-tools.js";
import { pgToolsOptions } from "../../src/backup/pg-tools-options.js";

const local = pgConnectionFromUrl("postgresql://u:secret@127.0.0.1:5433/minipaas");
const docker = (platform: NodeJS.Platform) => pgToolsOptions({}, platform);

describe("pgToolCommand", () => {
  it("runs the tool in the server's image, passing variables by name only", () => {
    const tool = pgToolCommand("pg_dump", ["--format=custom"], local, docker("darwin"));
    expect(tool.command).toBe("docker");
    expect(tool.args).toEqual([
      "run",
      "--rm",
      "-i",
      "--add-host",
      "host.docker.internal:host-gateway",
      "-e",
      "PGHOST",
      "-e",
      "PGPORT",
      "-e",
      "PGUSER",
      "-e",
      "PGDATABASE",
      "-e",
      "PGPASSWORD",
      "postgres:18-alpine",
      "pg_dump",
      "--format=custom",
    ]);
    expect(tool.args.join(" ")).not.toContain("secret");
    expect(tool.env).toMatchObject({ PGHOST: "host.docker.internal", PGPASSWORD: "secret" });
  });

  it("uses the host network on Linux and leaves remote hosts alone", () => {
    const linux = pgToolCommand("psql", [], local, docker("linux"));
    expect(linux.args.slice(3, 5)).toEqual(["--network", "host"]);
    expect(linux.env.PGHOST).toBe("127.0.0.1");

    const remote = pgConnectionFromUrl("postgresql://u:p@db.internal/app");
    const tool = pgToolCommand("psql", [], remote, docker("darwin"));
    expect(tool.args).not.toContain("--add-host");
    expect(tool.env.PGHOST).toBe("db.internal");
  });

  it("runs host tools directly with PG_TOOLS=host", () => {
    const host = pgToolsOptions({ PG_TOOLS: "host" }, "darwin");
    expect(pgToolCommand("pg_restore", ["--list"], local, host)).toEqual({
      command: "pg_restore",
      args: ["--list"],
      env: local.env,
    });
  });

  it("reads PG_TOOLS and PG_TOOLS_IMAGE", () => {
    expect(pgToolsOptions({ PG_TOOLS_IMAGE: "postgres:18.1" }, "linux").image).toBe(
      "postgres:18.1",
    );
    expect(() => pgToolsOptions({ PG_TOOLS: "brew" }, "linux")).toThrow(
      "PG_TOOLS must be docker or host",
    );
  });
});
