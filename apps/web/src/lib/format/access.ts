import type { MeDto, ProjectDto } from "@minipaas/contracts";

/**
 * Only the owner adds apps to or deploys a project; admins may view and delete others'
 * (ADR 0002). When the user is unknown (API down), leave buttons enabled: the API decides.
 */
export const canChangeProject = (project: Pick<ProjectDto, "ownerId">, me: MeDto | null) =>
  me === null || project.ownerId === me.id;

export const isAdmin = (me: MeDto | null) => me?.role === "ADMIN";

/** The line shown on someone else's project. */
export const notOwnerNotice = (ownerName: string) =>
  `Owned by ${ownerName}. Admins can view and delete this project, but only the owner can add apps or deploy.`;

/** "@login" for GitHub users, "Local admin" for the dev admin. */
export const signInHandle = (githubLogin: string | null) =>
  githubLogin ? `@${githubLogin}` : "Local admin";

/** Why deploy and create buttons are disabled for this user, or undefined when they aren't. */
export const notOwnerReason = (project: Pick<ProjectDto, "ownerId">, me: MeDto | null) =>
  canChangeProject(project, me) ? undefined : "Only the project owner can do this.";
