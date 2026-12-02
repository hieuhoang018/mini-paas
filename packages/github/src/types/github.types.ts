/** GitHub ids are int64 on GitHub's side; they're bigint here, like in the database. */
export type GithubId = bigint;

export interface GithubAccount {
  login: string;
  /** "User" or "Organization". */
  type: string;
}

export interface GithubInstallationInfo {
  id: GithubId;
  account: GithubAccount;
  suspendedAt: Date | null;
}

export interface GithubRepository {
  id: GithubId;
  /** "owner/name". */
  fullName: string;
  defaultBranch: string;
  private: boolean;
}

/** What MiniPaaS needs from GitHub with App credentials. Implemented by createGithubAppClient. */
export interface GithubAppClient {
  /** Null when GitHub doesn't know the installation (or it isn't this app's). */
  getInstallation(installationId: GithubId): Promise<GithubInstallationInfo | null>;
  /** Repositories the installation was granted, sorted by full name. */
  listInstallationRepositories(installationId: GithubId): Promise<GithubRepository[]>;
  branchExists(installationId: GithubId, fullName: string, branch: string): Promise<boolean>;
}

export interface GithubAppCredentials {
  /** The App's id (or client id); the JWT issuer. */
  appId: string;
  /** PEM, as downloaded from the App settings (PKCS#1 or PKCS#8). */
  privateKeyPem: string;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
