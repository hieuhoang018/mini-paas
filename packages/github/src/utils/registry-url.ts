import { DEFAULT_REGISTRY_URL } from "../constants/github.constants.js";

/**
 * Parses REGISTRY_URL: an http(s) origin such as https://ghcr.io or http://127.0.0.1:5000
 * (a local test registry). Empty means the default. Returns the origin without a slash.
 */
export function parseRegistryUrl(raw: string | undefined): string {
  const value = raw?.trim() || DEFAULT_REGISTRY_URL;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("REGISTRY_URL must be a URL such as https://ghcr.io");
  }
  if (!["http:", "https:"].includes(url.protocol) || url.pathname !== "/" || url.search) {
    throw new Error("REGISTRY_URL must be an http(s) origin such as https://ghcr.io");
  }
  return url.origin;
}

/**
 * The repository path of `imageReference` on `registryHost`, e.g. ("ghcr.io/o/r", "ghcr.io")
 * → "o/r". Null when the image is on another registry.
 */
export function repositoryOnRegistry(imageReference: string, registryHost: string): string | null {
  const prefix = `${registryHost}/`;
  if (!imageReference.startsWith(prefix)) return null;
  const repository = imageReference.slice(prefix.length);
  return repository.length > 0 ? repository : null;
}
