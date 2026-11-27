import { MAX_SLUG_LENGTH } from "../constants/slugs.js";

/** "My Cool App!" → "my-cool-app". May return "" when the name has no usable characters. */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/, "");
}
