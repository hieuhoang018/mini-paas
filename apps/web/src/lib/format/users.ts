import type { UserRole } from "@minipaas/contracts";

export const roleLabel = (role: UserRole) => (role === "ADMIN" ? "Admin" : "Developer");

/** Invite failures in the dialog's words; other codes fall back to the API's message. */
const INVITE_ERRORS: Record<string, string> = {
  GITHUB_USER_NOT_FOUND: "No GitHub user has that username.",
  ALREADY_A_USER: "That person already has an account.",
  INVITE_EXISTS: "That person already has an invite.",
};

export const inviteErrorMessage = (code: string, fallback: string) =>
  INVITE_ERRORS[code] ?? fallback;

/** User changes refused by the API, e.g. removing the last admin. */
const UPDATE_ERRORS: Record<string, string> = {
  LAST_ADMIN: "MiniPaaS needs at least one active admin.",
  CANNOT_CHANGE_SELF: "You can't change your own account.",
};

export const updateErrorMessage = (code: string, fallback: string) =>
  UPDATE_ERRORS[code] ?? fallback;
