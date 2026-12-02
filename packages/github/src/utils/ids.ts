/** GitHub ids arrive as JSON numbers (all below 2^53 today) and are stored as BIGINT. */
export const toGithubId = (value: number): bigint => BigInt(value);

/** Parses an id from a query string or path (e.g. `installation_id`); null if not a positive int. */
export function parseGithubId(value: string | null | undefined): bigint | null {
  if (!value || !/^[1-9]\d{0,18}$/.test(value)) return null;
  const id = BigInt(value);
  return id <= 9_223_372_036_854_775_807n ? id : null;
}
