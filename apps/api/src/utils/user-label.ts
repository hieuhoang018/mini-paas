/** What the dashboard shows for a user: display name, else email, else a placeholder. */
export function userLabel(user: { displayName: string | null; email: string | null }): string {
  return user.displayName?.trim() || user.email || "Unknown user";
}
