/**
 * Where to send the browser to install the App on chosen repositories. GitHub sends it back
 * to the App's setup URL with `installation_id` and this `state`.
 */
export function installUrl(appSlug: string, state: string): string {
  const url = new URL(`https://github.com/apps/${encodeURIComponent(appSlug)}/installations/new`);
  url.searchParams.set("state", state);
  return url.toString();
}
