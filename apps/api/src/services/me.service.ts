import type { UserLimitsDto } from "@minipaas/contracts";
import { UnauthorizedError } from "../errors/unauthorized.error.js";
import type { UserRepository, UserWithIdentities } from "../repositories/user.repository.js";
import type { PlatformLimits } from "../types/limits.types.js";
import type { CurrentUser } from "../types/user.types.js";

export interface MeService {
  /** The signed-in user with their sign-in identities. */
  me(viewer: CurrentUser): Promise<UserWithIdentities>;
  /** What every user may create, so the dashboard can say when they're at the limit. */
  limits: UserLimitsDto;
}

export function createMeService(deps: {
  users: Pick<UserRepository, "findById">;
  limits: Pick<PlatformLimits, "projectsPerUser" | "appsPerProject">;
}): MeService {
  return {
    limits: {
      projectsPerUser: deps.limits.projectsPerUser,
      appsPerProject: deps.limits.appsPerProject,
    },
    async me(viewer) {
      // The session was valid a moment ago; a missing row means the user was just removed.
      const user = await deps.users.findById(viewer.id);
      if (!user) throw new UnauthorizedError();
      return user;
    },
  };
}
