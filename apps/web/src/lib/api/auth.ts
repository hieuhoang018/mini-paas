import { apiRequest } from "./http";

/** Ends the session; the API clears the cookie. Always succeeds (204). */
export const signOut = () => apiRequest<void>("/auth/sign-out", { method: "POST" });
