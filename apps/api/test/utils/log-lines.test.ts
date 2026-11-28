import { describe, expect, it } from "vitest";
import { toLogLines } from "../../src/utils/log-lines.js";

describe("toLogLines", () => {
  it("splits on LF and CRLF and drops the trailing empty line", () => {
    expect(toLogLines("a\r\nb\nc\n", 100)).toEqual({ lines: ["a", "b", "c"], truncated: false });
  });

  it("strips ANSI colors and control characters but keeps tabs", () => {
    expect(toLogLines("\u001b[31mred\u001b[0m\tok\u0007\n", 100).lines).toEqual(["red\tok"]);
  });

  it("caps long lines and reports truncation", () => {
    expect(toLogLines("abcdef\n", 3)).toEqual({ lines: ["abc…"], truncated: true });
  });

  it("drops the partial first line when the byte limit was hit", () => {
    expect(toLogLines("tial\nfull\n", 100, true)).toEqual({ lines: ["full"], truncated: true });
  });

  it("returns no lines for empty output", () => {
    expect(toLogLines("", 100).lines).toEqual([]);
  });
});
