import { describe, expect, it } from "vitest";
import { isUuid, shortId } from "../../src/utils/ids.js";
import { PROJECT_ID } from "../fixtures/app-spec.fixture.js";

describe("ids", () => {
  it("recognises lowercase UUIDs only", () => {
    expect(isUuid(PROJECT_ID)).toBe(true);
    expect(isUuid(PROJECT_ID.toUpperCase())).toBe(false);
    expect(isUuid("not-a-uuid")).toBe(false);
  });

  it("shortens a UUID without dashes", () => {
    expect(shortId(PROJECT_ID, 12)).toBe("0f8fad5bd9cb");
  });
});
