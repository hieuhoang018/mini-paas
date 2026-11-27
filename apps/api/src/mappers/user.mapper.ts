import type { UserDto } from "../types/dto.types.js";
import type { CurrentUser } from "../types/user.types.js";

export function toUserDto(user: CurrentUser): UserDto {
  return { id: user.id, email: user.email, role: user.role };
}
