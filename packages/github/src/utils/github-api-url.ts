import { GITHUB_API_URL } from "../constants/github.constants.js";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

/**
 * Parses GITHUB_API_URL, the origin of GitHub's REST API. Empty means https://api.github.com.
 * It exists so tests can point the API at a fake GitHub; plain http is only accepted on a
 * loopback host, so App tokens never cross a network unencrypted.
 */
export function parseGithubApiUrl(raw: string | undefined): string {
  const value = raw?.trim() || GITHUB_API_URL;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("GITHUB_API_URL must be a URL such as https://api.github.com");
  }
  const secure = url.protocol === "https:";
  const loopbackHttp = url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname);
  if ((!secure && !loopbackHttp) || url.pathname !== "/" || url.search || url.username) {
    throw new Error(
      "GITHUB_API_URL must be an https origin such as https://api.github.com (http only on 127.0.0.1)",
    );
  }
  return url.origin;
}
