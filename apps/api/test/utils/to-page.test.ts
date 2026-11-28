import { describe, expect, it } from "vitest";
import { toPage } from "../../src/utils/to-page.js";

const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `r${i}` }));

describe("toPage", () => {
  it("uses the extra row only to signal another page", () => {
    expect(toPage(rows(3), 2)).toEqual({ items: [{ id: "r0" }, { id: "r1" }], nextCursor: "r1" });
  });

  it("has no next cursor on the last page", () => {
    expect(toPage(rows(2), 2).nextCursor).toBeNull();
  });
});
