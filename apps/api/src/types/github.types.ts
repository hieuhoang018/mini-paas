import type { GithubAppClient } from "@minipaas/github";
import type { InstallStateSigner } from "../utils/install-state.js";

/** Everything the API needs to talk to GitHub. Absent when GitHub isn't configured. */
export interface GithubIntegration {
  client: GithubAppClient;
  appSlug: string;
  states: InstallStateSigner;
  /** Verifies webhook bodies (X-Hub-Signature-256). */
  webhookSecret: string;
}

/** Source columns of a GitHub app, as stored on Application. */
export interface GithubSourceFields {
  sourceType: "GITHUB";
  installationId: string;
  githubRepoId: bigint;
  githubRepoFullName: string;
  githubBranch: string;
  githubWorkflowPath: string;
}

/** What `POST /projects/:id/applications` takes in place of `image`. */
export interface GithubSourceInput {
  installationId: string;
  repositoryId: bigint;
  /** Defaults to the repository's default branch. */
  branch?: string | undefined;
}
