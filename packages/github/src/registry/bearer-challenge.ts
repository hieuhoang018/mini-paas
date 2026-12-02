export interface BearerChallenge {
  realm: string;
  service: string | null;
  scope: string | null;
}

/**
 * Parses a registry's `WWW-Authenticate: Bearer realm="…",service="…",scope="…"` header.
 * Null for anything else (e.g. Basic auth, which anonymous pulls can't answer).
 */
export function parseBearerChallenge(header: string | null): BearerChallenge | null {
  if (!header || !/^bearer\s/i.test(header)) return null;
  const params = new Map<string, string>();
  for (const match of header.slice(7).matchAll(/([a-z]+)="([^"]*)"/gi)) {
    params.set(match[1]!.toLowerCase(), match[2]!);
  }
  const realm = params.get("realm");
  return realm
    ? { realm, service: params.get("service") ?? null, scope: params.get("scope") ?? null }
    : null;
}
