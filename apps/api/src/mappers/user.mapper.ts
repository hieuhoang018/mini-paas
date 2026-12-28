import type { AuthMode, MeDto, UserDto, UserLimitsDto } from "@minipaas/contracts";
import type { UserWithIdentities } from "../repositories/user.repository.js";
import type { CurrentUser } from "../types/user.types.js";
import { userLabel } from "../utils/user-label.js";

export function toUserDto(user: CurrentUser): UserDto {
  return { id: user.id, name: userLabel(user), email: user.email, role: user.role };
}

export function toMeDto(
  user: UserWithIdentities,
  authMode: AuthMode,
  limits: UserLimitsDto,
): MeDto {
  const github = user.identities.find((identity) => identity.provider === "GITHUB");
  return { ...toUserDto(user), githubLogin: github?.providerLogin ?? null, authMode, limits };
}
