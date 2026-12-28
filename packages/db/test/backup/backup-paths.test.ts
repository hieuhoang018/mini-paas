import { describe, expect, it } from "vitest";
import { assertOutsideRepo, backupDir, backupFileName } from "../../src/backup/backup-paths.js";
import { databaseStamp } from "../../src/backup/backup-stamp.js";
import { isDatabaseName, quoteIdentifier } from "../../src/backup/database-name.js";

describe("backup paths", () => {
  it("defaults to ~/minipaas-backups and resolves BACKUP_DIR from where the command ran", () => {
    expect(backupDir({}, "/home/ada", "/work")).toBe("/home/ada/minipaas-backups");
    expect(backupDir({ BACKUP_DIR: "../bk" }, "/home/ada", "/work/repo")).toBe("/work/bk");
  });

  it("refuses folders inside the repository", () => {
    expect(() => assertOutsideRepo("/work/repo", "/work/repo")).toThrow(/inside the repository/);
    expect(() => assertOutsideRepo("/work/repo/backups", "/work/repo/")).toThrow(/inside/);
    expect(() => assertOutsideRepo("/work/repo-backups", "/work/repo")).not.toThrow();
    expect(() => assertOutsideRepo("/home/ada/minipaas-backups", "/work/repo")).not.toThrow();
  });

  it("names files and side databases by UTC time", () => {
    const now = new Date("2026-12-28T12:05:01.123Z");
    expect(backupFileName("minipaas", now)).toBe("minipaas-20261228T120501Z.dump");
    expect(databaseStamp(now)).toBe("20261228t120501z");
  });

  it("accepts only plain database names", () => {
    expect(isDatabaseName("minipaas_restore")).toBe(true);
    expect(isDatabaseName("Minipaas")).toBe(false);
    expect(isDatabaseName('x"; DROP DATABASE y; --')).toBe(false);
    expect(quoteIdentifier("a")).toBe('"a"');
  });
});
