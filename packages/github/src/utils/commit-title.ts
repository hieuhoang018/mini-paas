import { COMMIT_TITLE_MAX } from "../constants/github.constants.js";

/** First line of a commit message, trimmed and cut to COMMIT_TITLE_MAX characters. */
export function commitTitle(message: string | null | undefined): string | null {
  const first = message?.split(/\r?\n/, 1)[0]?.trim();
  if (!first) return null;
  return first.length > COMMIT_TITLE_MAX ? `${first.slice(0, COMMIT_TITLE_MAX - 1)}…` : first;
}
