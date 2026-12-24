import type { UserDto } from "@minipaas/contracts";
import type { CurrentUser } from "../types/user.types.js";
import { userLabel } from "../utils/user-label.js";

export function toUserDto(user: CurrentUser): UserDto {
  return { id: user.id, name: userLabel(user), email: user.email, role: user.role };
}
