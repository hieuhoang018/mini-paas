import { UnauthorizedError } from "../errors/unauthorized.error.js";
import type { UserRepository, UserWithIdentities } from "../repositories/user.repository.js";
import type { CurrentUser } from "../types/user.types.js";

export interface MeService {
  /** The signed-in user with their sign-in identities. */
  me(viewer: CurrentUser): Promise<UserWithIdentities>;
}

export function createMeService(deps: { users: Pick<UserRepository, "findById"> }): MeService {
  return {
    async me(viewer) {
      // The session was valid a moment ago; a missing row means the user was just removed.
      const user = await deps.users.findById(viewer.id);
      if (!user) throw new UnauthorizedError();
      return user;
    },
  };
}
