import { describe, expect, it } from "vitest";
import { parseGithubApiUrl, parseGithubWebUrl } from "../../src/utils/github-api-url.js";

describe("parseGithubApiUrl", () => {
  it("defaults to api.github.com and returns the origin", () => {
    expect(parseGithubApiUrl(undefined)).toBe("https://api.github.com");
    expect(parseGithubApiUrl(" ")).toBe("https://api.github.com");
    expect(parseGithubApiUrl("https://api.github.com/")).toBe("https://api.github.com");
  });

  it("accepts plain http only on a loopback host", () => {
    expect(parseGithubApiUrl("http://127.0.0.1:4010")).toBe("http://127.0.0.1:4010");
    expect(parseGithubApiUrl("http://localhost:4010/")).toBe("http://localhost:4010");
  });

  it.each([
    "api.github.com",
    "http://api.github.com",
    "http://10.0.0.5:4010",
    "ftp://127.0.0.1",
    "https://ghe.example.com/api/v3",
    "https://api.github.com/?x=1",
    "https://user:pass@api.github.com",
  ])("rejects %j", (value) => {
    expect(() => parseGithubApiUrl(value)).toThrow(/GITHUB_API_URL/);
  });
});

describe("parseGithubWebUrl", () => {
  it("defaults to github.com and follows the same rules", () => {
    expect(parseGithubWebUrl(undefined)).toBe("https://github.com");
    expect(parseGithubWebUrl("http://127.0.0.1:4010/")).toBe("http://127.0.0.1:4010");
    expect(() => parseGithubWebUrl("http://github.example")).toThrow(/GITHUB_WEB_URL/);
  });
});
