import { describe, expect, it } from "vitest";
import { parseRestoreArgs } from "../../src/backup/restore-args.js";

describe("parseRestoreArgs", () => {
  it("reads --into and --replace", () => {
    expect(parseRestoreArgs(["b.dump", "--into", "scratch"])).toEqual({
      file: "b.dump",
      target: { kind: "new", database: "scratch" },
    });
    expect(parseRestoreArgs(["--", "b.dump", "--replace", "--yes"]).target).toEqual({
      kind: "replace",
      confirmed: true,
    });
    expect(parseRestoreArgs(["b.dump", "--replace"]).target).toEqual({
      kind: "replace",
      confirmed: false,
    });
  });

  it("needs exactly one file and one target", () => {
    expect(() => parseRestoreArgs([])).toThrow(/Usage/);
    expect(() => parseRestoreArgs(["b.dump"])).toThrow(/Pick --into or --replace/);
    expect(() => parseRestoreArgs(["b.dump", "--into", "x", "--replace"])).toThrow(/Pick/);
    expect(() => parseRestoreArgs(["a.dump", "b.dump", "--replace"])).toThrow(/one backup file/);
    expect(() => parseRestoreArgs(["b.dump", "--force"])).toThrow(/Unknown option --force/);
    expect(() => parseRestoreArgs(["b.dump", "--into", "Bad-Name"])).toThrow(/lower case/);
  });
});
