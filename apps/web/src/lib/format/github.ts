import type { GithubInstallationDto } from "@minipaas/contracts";

/** GitHub's settings page for an installation, where repository access is managed. */
export function installationSettingsUrl(installation: GithubInstallationDto): string {
  const id = encodeURIComponent(installation.githubInstallationId);
  return installation.accountType === "Organization"
    ? `https://github.com/organizations/${encodeURIComponent(installation.accountLogin)}/settings/installations/${id}`
    : `https://github.com/settings/installations/${id}`;
}

/** Setup-page outcome for an API error code from linking an installation. */
export function linkErrorMessage(code: string | undefined): string {
  switch (code) {
    case "INVALID_INSTALL_STATE":
      return "This install link expired or was already used. Start again from the GitHub page.";
    case "INSTALLATION_LINKED_ELSEWHERE":
      return "This installation is linked to another user.";
    case "INSTALLATION_SUSPENDED":
      return "The installation is suspended on GitHub. Unsuspend it there, then try again.";
    case "GITHUB_NOT_CONFIGURED":
      return "GitHub isn't set up on this MiniPaaS server.";
    default:
      return "GitHub couldn't be connected. Try again from the GitHub page.";
  }
}
