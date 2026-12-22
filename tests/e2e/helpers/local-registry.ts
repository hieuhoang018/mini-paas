import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

/** The registry `pnpm cluster:up` creates; the cluster pulls from it through a mirror. */
export const LOCAL_REGISTRY = {
  url: "http://127.0.0.1:5050",
  host: "127.0.0.1:5050",
} as const;

const MANIFEST_TYPES = [
  "application/vnd.oci.image.index.v1+json",
  "application/vnd.oci.image.manifest.v1+json",
  "application/vnd.docker.distribution.manifest.list.v2+json",
  "application/vnd.docker.distribution.manifest.v2+json",
].join(", ");

export async function assertLocalRegistry(): Promise<void> {
  try {
    const res = await fetch(`${LOCAL_REGISTRY.url}/v2/`, { signal: AbortSignal.timeout(2_000) });
    if (res.ok) return;
  } catch {
    // Reported below.
  }
  throw new Error(`No registry on ${LOCAL_REGISTRY.host} (run \`pnpm cluster:up\`)`);
}

/**
 * Does what the workflow template does on GitHub: pushes `source` as
 * `<registry>/<repository>:<tag>`. Returns the digest the registry serves for the tag.
 */
export async function pushImage(source: string, repository: string, tag: string): Promise<string> {
  const target = `${LOCAL_REGISTRY.host}/${repository}:${tag}`;
  await run("docker", ["pull", "--quiet", source]);
  await run("docker", ["tag", source, target]);
  try {
    await run("docker", ["push", "--quiet", target]);
  } finally {
    await run("docker", ["rmi", target]).catch(() => {});
  }
  return manifestDigest(repository, tag);
}

async function manifestDigest(repository: string, tag: string): Promise<string> {
  const res = await fetch(`${LOCAL_REGISTRY.url}/v2/${repository}/manifests/${tag}`, {
    method: "HEAD",
    headers: { accept: MANIFEST_TYPES },
  });
  const digest = res.headers.get("docker-content-digest");
  if (!res.ok || !digest) throw new Error(`${repository}:${tag} isn't on the local registry`);
  return digest;
}
