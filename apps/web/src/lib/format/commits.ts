/** First 7 characters of a commit sha, as GitHub shows it. */
export const shortSha = (sha: string) => sha.slice(0, 7);

const PINNED = /^(.+)@sha256:([a-f0-9]{64})$/;

/** "ghcr.io/o/r@sha256:1a2b3c4d5e6f…" → "ghcr.io/o/r@sha256:1a2b3c4d5e6f"; other images unchanged. */
export function shortImage(image: string): string {
  const match = PINNED.exec(image);
  return match ? `${match[1]}@sha256:${match[2]!.slice(0, 12)}` : image;
}

/** "sha256:…" of a pinned image, or null. */
export function digestOf(image: string): string | null {
  const match = PINNED.exec(image);
  return match ? `sha256:${match[2]}` : null;
}

/** github.com page of a repository ("owner/name"). */
export const repositoryUrl = (fullName: string) => `https://github.com/${fullName}`;
