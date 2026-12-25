/**
 * "owner/name" as GitHub allows it (owner: letters, digits, hyphens; name: letters, digits,
 * ".", "_", "-", but not "." or ".."). Safe to put in an API path.
 */
const FULL_NAME = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/;
/** OCI repository path: lowercase components joined by "/", separators not doubled. */
const OCI_REPOSITORY =
  /^[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*(?:\/[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*)*$/;
const OCI_TAG = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/;
const DIGEST = /^sha256:[a-f0-9]{64}$/;
const COMMIT_SHA = /^[a-f0-9]{40}$/;

/**
 * A branch name git accepts (git check-ref-format, simplified): no "..", no component starting
 * with "." or ending with ".lock", no spaces, control characters, or ~^:?*[\\, and no leading,
 * trailing, or doubled "/". At most 255 characters.
 */
export function isBranchName(value: string): boolean {
  if (!value || value.length > 255 || value === "@") return false;
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x20\x7f~^:?*[\\]|\.\.|@\{|\/\/|^\/|\/$|\.$/.test(value)) return false;
  return value.split("/").every((part) => !part.startsWith(".") && !part.endsWith(".lock"));
}

/**
 * A GitHub username: letters, digits, and hyphens, not starting with one, up to 39 characters.
 * Looser than GitHub's rules for new accounts (some older logins end in or double a hyphen).
 * Safe to put in an API path.
 */
const LOGIN = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/;
export const isGithubLogin = (value: string): boolean => LOGIN.test(value);
export const isRepositoryFullName = (value: string): boolean => FULL_NAME.test(value);
export const isOciRepository = (value: string): boolean => OCI_REPOSITORY.test(value);
export const isOciTag = (value: string): boolean => OCI_TAG.test(value);
export const isDigest = (value: string): boolean => DIGEST.test(value);
export const isCommitSha = (value: string): boolean => COMMIT_SHA.test(value);

/**
 * The GHCR repository the workflow template pushes to: the GitHub full name, lowercased
 * (image names must be lowercase). Null when the result isn't a valid OCI repository.
 */
export function ghcrRepository(fullName: string): string | null {
  const repository = fullName.toLowerCase();
  return isRepositoryFullName(fullName) && isOciRepository(repository) ? repository : null;
}

/** e.g. imageAtDigest("ghcr.io", "octo/app", "sha256:…") → "ghcr.io/octo/app@sha256:…". */
export const imageAtDigest = (registryHost: string, repository: string, digest: string): string =>
  `${registryHost}/${repository}@${digest}`;
