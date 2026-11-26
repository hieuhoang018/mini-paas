const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}

/** First `length` hex chars of a UUID, dashes removed (lowercase, DNS-safe). */
export function shortId(uuid: string, length: number): string {
  return uuid.replaceAll("-", "").slice(0, length);
}
