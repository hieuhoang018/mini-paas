// ANSI escape sequences (colors, cursor moves) and other control characters, except tab.
// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-?]*[ -/]*[@-~]|\u001b[@-_]/g;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/g;

export interface LogLines {
  lines: string[];
  /** True when the byte cap cut the output, or a line was shortened. */
  truncated: boolean;
}

/**
 * Turns raw container output into display-safe lines: no escape codes or control characters,
 * each line capped. When `hitByteLimit`, the first line may be partial and is dropped.
 */
export function toLogLines(raw: string, maxLineLength: number, hitByteLimit = false): LogLines {
  let lines = raw.split(/\r?\n/);
  if (lines.at(-1) === "") lines.pop();
  if (hitByteLimit && lines.length > 1) lines = lines.slice(1);

  let shortened = false;
  const cleaned = lines.map((line) => {
    const text = line.replace(ANSI, "").replace(CONTROL, "");
    if (text.length <= maxLineLength) return text;
    shortened = true;
    return `${text.slice(0, maxLineLength)}…`;
  });
  return { lines: cleaned, truncated: hitByteLimit || shortened };
}
