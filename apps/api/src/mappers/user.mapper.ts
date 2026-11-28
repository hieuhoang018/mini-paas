import type { UserDto } from "@minipaas/contracts";
import type { CurrentUser } from "../types/user.types.js";

export function toUserDto(user: CurrentUser): UserDto {
  return { id: user.id, email: user.email, role: user.role };
}
