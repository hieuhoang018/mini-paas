/**
 * Messages for `/sign-in?error=<reason>`: the reasons the API's sign-in callback redirects
 * with (apps/api/src/routes/auth.routes.ts). Unknown reasons get the generic message.
 */
const SIGN_IN_ERRORS: Record<string, string> = {
  not_invited:
    "This GitHub account hasn't been invited. Ask an admin for an invite, then sign in again.",
  disabled: "This account is disabled. Ask an admin to enable it.",
  expired: "Sign-in took too long or was started in another tab. Try again.",
  cancelled: "Sign-in was cancelled on GitHub.",
  github: "GitHub couldn't confirm who you are. Try again in a moment.",
  rate_limited: "Too many sign-in attempts. Wait a few minutes, then try again.",
};

const FALLBACK = "Sign-in didn't finish. Try again.";

export function signInErrorMessage(reason: string | undefined): string | null {
  if (!reason) return null;
  return SIGN_IN_ERRORS[reason] ?? FALLBACK;
}
