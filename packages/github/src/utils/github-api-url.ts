import { GITHUB_API_URL, GITHUB_WEB_URL } from "../constants/github.constants.js";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

function parseGithubOrigin(raw: string | undefined, variable: string, fallback: string): string {
  const value = raw?.trim() || fallback;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${variable} must be a URL such as ${fallback}`);
  }
  const secure = url.protocol === "https:";
  const loopbackHttp = url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname);
  if ((!secure && !loopbackHttp) || url.pathname !== "/" || url.search || url.username) {
    throw new Error(
      `${variable} must be an https origin such as ${fallback} (http only on 127.0.0.1)`,
    );
  }
  return url.origin;
}

/**
 * Parses GITHUB_API_URL, the origin of GitHub's REST API. Empty means https://api.github.com.
 * It exists so tests can point the API at a fake GitHub; plain http is only accepted on a
 * loopback host, so App tokens never cross a network unencrypted.
 */
export const parseGithubApiUrl = (raw: string | undefined): string =>
  parseGithubOrigin(raw, "GITHUB_API_URL", GITHUB_API_URL);

/** Parses GITHUB_WEB_URL (sign-in pages and code exchange), default https://github.com. Same rules. */
export const parseGithubWebUrl = (raw: string | undefined): string =>
  parseGithubOrigin(raw, "GITHUB_WEB_URL", GITHUB_WEB_URL);
