import type { GithubInstallation } from "@minipaas/db";
import type { GithubAppClient, GithubInstallationInfo, GithubRepository } from "@minipaas/github";
import type { GithubInstallationRepository } from "../../src/repositories/github-installation.repository.js";
import type { GithubIntegration } from "../../src/types/github.types.js";
import { createInstallStateSigner } from "../../src/utils/install-state.js";

export const GH_INSTALLATION_ID = 51_234_567n;
export const HELLO_REPO: GithubRepository = {
  id: 812_345_678n,
  fullName: "Octo/Hello",
  defaultBranch: "main",
  private: false,
};

/** A GitHub App client answering from memory. Records branch checks. */
export function fakeGithubClient(
  options: {
    installations?: GithubInstallationInfo[];
    repositories?: GithubRepository[];
    branches?: string[];
    fail?: Error;
  } = {},
) {
  const installations = options.installations ?? [
    { id: GH_INSTALLATION_ID, account: { login: "octo", type: "User" }, suspendedAt: null },
  ];
  const branches = new Set(options.branches ?? ["main", "release/1.0"]);
  const branchChecks: string[] = [];
  const failIfSet = () => {
    if (options.fail) throw options.fail;
  };

  const client: GithubAppClient = {
    async getInstallation(id) {
      failIfSet();
      return installations.find((i) => i.id === id) ?? null;
    },
    async listInstallationRepositories() {
      failIfSet();
      return options.repositories ?? [HELLO_REPO];
    },
    async branchExists(_id, fullName, branch) {
      failIfSet();
      branchChecks.push(`${fullName}@${branch}`);
      return branches.has(branch);
    },
  };
  return { client, branchChecks };
}

export const WEBHOOK_SECRET = "test-webhook-secret-0123456789";

export function fakeGithubIntegration(client: GithubAppClient): GithubIntegration {
  return {
    client,
    appSlug: "minipaas-test",
    states: createInstallStateSigner(Buffer.alloc(32, 1)),
    webhookSecret: WEBHOOK_SECRET,
  };
}

export function makeInstallation(overrides: Partial<GithubInstallation> = {}): GithubInstallation {
  const now = new Date("2026-12-02T10:00:00Z");
  return {
    id: "0190a000-0000-7000-8000-0000000000f1",
    githubInstallationId: GH_INSTALLATION_ID,
    ownerId: "owner",
    accountLogin: "octo",
    accountType: "User",
    suspendedAt: null,
    removedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

export function fakeInstallationRepository(seed: GithubInstallation[] = []) {
  const rows = [...seed];
  const repo: GithubInstallationRepository = {
    async link(input) {
      const existing = rows.find((r) => r.githubInstallationId === input.githubInstallationId);
      if (existing) return { installation: existing, created: false };
      const installation = makeInstallation({ ...input, id: crypto.randomUUID() });
      rows.push(installation);
      return { installation, created: true };
    },
    listActiveByOwner: async (ownerId) =>
      rows.filter((r) => r.ownerId === ownerId && r.removedAt === null),
    findActiveForOwner: async (id, ownerId) =>
      rows.find((r) => r.id === id && r.ownerId === ownerId && r.removedAt === null) ?? null,
  };
  return { repo, rows };
}
