import type { AuthProvider, UserRole } from "@minipaas/db";

/** A new session's secret half stays with the caller; only the hash goes to the database. */
export interface NewSession {
  tokenHash: Uint8Array<ArrayBuffer>;
  expiresAt: Date;
}

/** A verified provider account trying to sign in. `login` as the provider spells it. */
export interface SignInAttempt {
  provider: AuthProvider;
  providerUserId: string;
  login: string;
  name: string | null;
  /** Lowercase; null when bootstrapping is off. Honoured only while no active admin exists. */
  bootstrapAdminLogin: string | null;
  session: NewSession;
  now: Date;
}

export type SignInRefusal = "not_invited" | "disabled";

export type SignInResult =
  | { outcome: "signed_in"; userId: string; via: "identity" | "invite" | "bootstrap" }
  | { outcome: "refused"; reason: SignInRefusal };

export interface NewInvite {
  provider: AuthProvider;
  providerUserId: string;
  /** Lowercase. */
  login: string;
  role: UserRole;
  invitedById: string;
  expiresAt: Date;
}
