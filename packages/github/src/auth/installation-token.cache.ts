import { TOKEN_REFRESH_MARGIN_MS } from "../constants/github.constants.js";

export interface InstallationToken {
  token: string;
  expiresAt: Date;
}

export type MintInstallationToken = (installationId: bigint) => Promise<InstallationToken>;

/**
 * Keeps installation tokens in memory only, until shortly before they expire. Concurrent
 * callers for the same installation share one request.
 */
export function createInstallationTokenCache(mint: MintInstallationToken, now = () => new Date()) {
  const tokens = new Map<bigint, InstallationToken>();
  const pending = new Map<bigint, Promise<InstallationToken>>();

  return {
    async get(installationId: bigint): Promise<string> {
      const cached = tokens.get(installationId);
      if (cached && cached.expiresAt.getTime() - now().getTime() > TOKEN_REFRESH_MARGIN_MS) {
        return cached.token;
      }
      let request = pending.get(installationId);
      if (!request) {
        request = mint(installationId).finally(() => pending.delete(installationId));
        pending.set(installationId, request);
      }
      const fresh = await request;
      tokens.set(installationId, fresh);
      return fresh.token;
    },
    /** Drop a token GitHub rejected (e.g. the installation's permissions changed). */
    forget(installationId: bigint): void {
      tokens.delete(installationId);
    },
  };
}
