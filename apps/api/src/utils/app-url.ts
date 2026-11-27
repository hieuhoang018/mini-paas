export function appHostname(slug: string, domain: string): string {
  return `${slug}.${domain}`;
}

export function publicAppUrl(hostname: string, port: number): string {
  return port === 80 ? `http://${hostname}` : `http://${hostname}:${port}`;
}
