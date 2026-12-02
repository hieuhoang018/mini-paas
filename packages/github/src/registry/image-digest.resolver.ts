import { REQUEST_TIMEOUT_MS, USER_AGENT } from "../constants/github.constants.js";
import { RegistryUnavailableError } from "../errors/registry.error.js";
import type { FetchLike } from "../types/github.types.js";
import { isDigest, isOciRepository, isOciTag } from "../utils/names.js";
import { parseBearerChallenge, type BearerChallenge } from "./bearer-challenge.js";

/**
 * - found: the tag exists; `digest` is its manifest digest ("sha256:…").
 * - not_found: the repository is readable but has no such tag.
 * - denied: anonymous pulls are refused: the package is private or doesn't exist (GHCR answers
 *   both the same way on purpose).
 * - invalid: the repository or tag isn't a valid OCI name; nothing was requested.
 */
export type DigestResult =
  | { status: "found"; digest: string }
  | { status: "not_found" }
  | { status: "denied" }
  | { status: "invalid" };

export interface ImageDigestResolver {
  /** Host to put in image references, e.g. "ghcr.io" or "127.0.0.1:5000". */
  readonly registryHost: string;
  /** Throws RegistryUnavailableError when the registry can't be asked (retry later). */
  resolve(repository: string, tag: string): Promise<DigestResult>;
}

export interface ImageDigestResolverOptions {
  /** Default "https://ghcr.io". Plain http only makes sense for a local test registry. */
  registryUrl?: string;
  fetch?: FetchLike;
}

const MANIFEST_TYPES = [
  "application/vnd.oci.image.index.v1+json",
  "application/vnd.oci.image.manifest.v1+json",
  "application/vnd.docker.distribution.manifest.list.v2+json",
  "application/vnd.docker.distribution.manifest.v2+json",
].join(", ");

/**
 * Resolves `<repository>:<tag>` to a digest with anonymous pulls only (Docker Registry v2
 * token flow), so only public images resolve, which is the MVP rule (§18 "Registry access").
 */
export function createImageDigestResolver(
  options: ImageDigestResolverOptions = {},
): ImageDigestResolver {
  const base = new URL(options.registryUrl ?? "https://ghcr.io");
  const fetchFn = options.fetch ?? fetch;

  async function send(url: string, init: RequestInit): Promise<Response> {
    try {
      return await fetchFn(url, {
        ...init,
        redirect: "error",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: { "user-agent": USER_AGENT, ...init.headers },
      });
    } catch {
      throw new RegistryUnavailableError(`Registry ${base.host} could not be reached`);
    }
  }

  /** Anonymous token for the challenge; null when the registry refuses one. */
  async function anonymousToken(challenge: BearerChallenge): Promise<string | null> {
    const realm = safeRealm(challenge.realm, base);
    if (!realm) throw new RegistryUnavailableError(`Registry ${base.host} sent an unusable realm`);
    if (challenge.service) realm.searchParams.set("service", challenge.service);
    if (challenge.scope) realm.searchParams.set("scope", challenge.scope);

    const response = await send(realm.toString(), { method: "GET" });
    if (response.status === 401 || response.status === 403) {
      await response.body?.cancel();
      return null;
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new RegistryUnavailableError(`Registry token request failed with ${response.status}`);
    }
    const body = (await response.json().catch(() => null)) as {
      token?: unknown;
      access_token?: unknown;
    } | null;
    const token = body?.token ?? body?.access_token;
    if (typeof token !== "string" || !token) {
      throw new RegistryUnavailableError("Registry token response had no token");
    }
    return token;
  }

  return {
    registryHost: base.host,

    async resolve(repository, tag) {
      if (!isOciRepository(repository) || !isOciTag(tag)) return { status: "invalid" };
      const url = new URL(`/v2/${repository}/manifests/${tag}`, base).toString();
      const head = (authorization?: string) =>
        send(url, {
          method: "HEAD",
          headers: { accept: MANIFEST_TYPES, ...(authorization ? { authorization } : {}) },
        });

      let response = await head();
      if (response.status === 401) {
        const challenge = parseBearerChallenge(response.headers.get("www-authenticate"));
        if (!challenge) return { status: "denied" };
        const token = await anonymousToken(challenge);
        if (!token) return { status: "denied" };
        response = await head(`Bearer ${token}`);
      }

      if (response.status === 404) return { status: "not_found" };
      if (response.status === 401 || response.status === 403) return { status: "denied" };
      if (!response.ok) {
        throw new RegistryUnavailableError(
          `Registry manifest request failed with ${response.status}`,
        );
      }
      const digest = response.headers.get("docker-content-digest");
      if (!digest || !isDigest(digest)) {
        throw new RegistryUnavailableError("Registry didn't return a sha256 digest");
      }
      return { status: "found", digest };
    },
  };
}

/** The token realm must be https, or on the registry's own origin (a local http registry). */
function safeRealm(realm: string, base: URL): URL | null {
  try {
    const url = new URL(realm);
    return url.protocol === "https:" || url.origin === base.origin ? url : null;
  } catch {
    return null;
  }
}
