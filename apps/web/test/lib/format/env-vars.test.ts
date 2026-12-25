import { describe, expect, it } from "vitest";
import {
  describeEnvChange,
  envChanged,
  issuesByRow,
  newNameProblem,
  rowsFrom,
  toEnvInput,
} from "../../../src/lib/format/env-vars";

const saved = [
  { name: "A", secret: false, value: "1", updatedAt: "t" },
  { name: "TOKEN", secret: true, value: null, updatedAt: "t" },
];

describe("env var helpers", () => {
  it("turns saved variables into rows with secrets kept", () => {
    expect(rowsFrom(saved)).toEqual([
      { name: "A", secret: false, value: "1", keep: false },
      { name: "TOKEN", secret: true, value: "", keep: true },
    ]);
  });

  it("sends kept secrets as keep, everything else with a value", () => {
    const rows = rowsFrom(saved);
    rows.push({ name: "NEW", secret: true, value: "s", keep: false });
    expect(toEnvInput(rows)).toEqual([
      { name: "A", secret: false, value: "1" },
      { name: "TOKEN", secret: true, keep: true },
      { name: "NEW", secret: true, value: "s" },
    ]);
  });

  it("detects changes", () => {
    const rows = rowsFrom(saved);
    expect(envChanged(saved, rows)).toBe(false);
    expect(envChanged(saved, [{ ...rows[0]!, value: "2" }, rows[1]!])).toBe(true);
    expect(envChanged(saved, [rows[0]!, { ...rows[1]!, keep: false }])).toBe(true);
    expect(envChanged(saved, [rows[0]!])).toBe(true);
  });

  it.each([
    ["", "Enter a name."],
    ["lower", "Use A–Z"],
    ["1A", "Use A–Z"],
    ["KUBERNETES_X", "reserved"],
    ["MINIPAAS_X", "reserved"],
    ["A", "already exists"],
    ["A".repeat(129), "at most 128"],
  ])("refuses the new name %j", (name, message) => {
    expect(newNameProblem(name, ["A"])).toContain(message);
  });

  it("accepts a good new name", () => {
    expect(newNameProblem("_OK_1", ["A"])).toBeNull();
  });

  it("maps API issues to rows by index", () => {
    const rows = rowsFrom(saved);
    expect(
      issuesByRow(rows, [
        { path: "variables.1.value", message: "Too big" },
        { path: "variables", message: "Total too big" },
      ]),
    ).toEqual({ TOKEN: "Too big", "": "Total too big" });
  });

  it("describes an audit event by the names it touched", () => {
    expect(describeEnvChange({ added: "B", updated: "A", removed: "C,A" })).toBe(
      "Changed environment variables: A, B, C",
    );
    expect(describeEnvChange(null)).toBe("Changed environment variables");
  });
});
