import { describe, expect, it } from "vitest";
import {
  appSlugSchema,
  imageSchema,
  paginationQuerySchema,
  slugSchema,
} from "../../src/schemas/common.schemas.js";

describe("imageSchema", () => {
  it.each([
    "nginx",
    "nginx:alpine",
    "nginx:1.28-alpine",
    "library/nginx:latest",
    "ghcr.io/owner/repo:v1.2.3",
    "localhost:5000/team/app",
    "registry.example.com:443/a/b/c:tag_1",
    `nginx@sha256:${"a".repeat(64)}`,
    `ghcr.io/o/r:v1@sha256:${"0".repeat(64)}`,
  ])("accepts %s", (ref) => {
    expect(imageSchema.safeParse(ref).success).toBe(true);
  });

  it.each([
    "",
    "Nginx",
    "nginx:",
    "nginx; rm -rf /",
    "nginx latest",
    "-nginx",
    "nginx@sha256:abc",
    "http://ghcr.io/a/b",
  ])("rejects %j", (ref) => {
    expect(imageSchema.safeParse(ref).success).toBe(false);
  });
});

describe("slugs", () => {
  it.each(["a", "my-app", "app2"])("accepts %s", (slug) => {
    expect(slugSchema.safeParse(slug).success).toBe(true);
  });

  it.each(["", "-a", "a-", "My-App", "a_b", "a".repeat(41)])("rejects %j", (slug) => {
    expect(slugSchema.safeParse(slug).success).toBe(false);
  });

  it("rejects reserved app slugs", () => {
    expect(appSlugSchema.safeParse("api").success).toBe(false);
    expect(appSlugSchema.safeParse("my-api").success).toBe(true);
  });
});

describe("paginationQuerySchema", () => {
  it("defaults limit to 20 and coerces strings", () => {
    expect(paginationQuerySchema.parse({})).toEqual({ limit: 20 });
    expect(paginationQuerySchema.parse({ limit: "5" })).toEqual({ limit: 5 });
  });

  it.each([{ limit: "0" }, { limit: "101" }, { cursor: "nope" }, { extra: "1" }])(
    "rejects %j",
    (query) => {
      expect(paginationQuerySchema.safeParse(query).success).toBe(false);
    },
  );
});
