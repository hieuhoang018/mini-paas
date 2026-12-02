/** Invalid GitHub App configuration (e.g. an unreadable private key). Never holds the key. */
export class GithubConfigError extends Error {
  override readonly name = "GithubConfigError";
}
