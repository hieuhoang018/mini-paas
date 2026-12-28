import { apiBaseUrl } from "./e2e-env.js";
import type { FakeGithubOAuth } from "./fake-github-oauth.js";

export interface SignInOutcome {
  /** Where the API sent the browser at the end: the dashboard, or its sign-in page. */
  location: string;
  /** `mp_session=<token>` to send as a Cookie header, or null when refused. */
  sessionCookie: string | null;
}

/** `name=value` of a Set-Cookie header with a non-empty value. */
function cookie(response: Response, name: string): string | null {
  for (const header of response.headers.getSetCookie()) {
    const [pair] = header.split(";");
    const [key, value] = pair!.split("=");
    if (key === name && value) return `${name}=${value}`;
  }
  return null;
}

/**
 * What a browser does for "Sign in with GitHub": start on the API, approve on (fake) GitHub,
 * come back to the callback with the sign-in cookie. The callback URL points at the dashboard
 * origin; the dashboard only proxies /api, so the same path is sent to the API directly.
 */
export async function signInWithGithub(
  github: FakeGithubOAuth,
  login: string,
): Promise<SignInOutcome> {
  github.approveAs(login);
  const start = await fetch(`${apiBaseUrl()}/api/v1/auth/github/start`, { redirect: "manual" });
  const pending = cookie(start, "mp_oauth");
  if (start.status !== 302 || !pending) throw new Error(`sign-in start answered ${start.status}`);

  const approved = await fetch(start.headers.get("location")!, { redirect: "manual" });
  if (approved.status !== 302) throw new Error(`fake GitHub answered ${approved.status}`);
  const callback = new URL(approved.headers.get("location")!);

  const done = await fetch(`${apiBaseUrl()}${callback.pathname}${callback.search}`, {
    redirect: "manual",
    headers: { cookie: pending },
  });
  return {
    location: done.headers.get("location") ?? "",
    sessionCookie: cookie(done, "mp_session"),
  };
}
