const DIGEST_SUFFIX = /^@sha256:[a-f0-9]{64}$/;

/** True when `image` is `repository` pinned to a digest, e.g. "ghcr.io/o/r@sha256:…". */
export function isPinnedTo(repository: string, image: string): boolean {
  return image.startsWith(repository) && DIGEST_SUFFIX.test(image.slice(repository.length));
}
