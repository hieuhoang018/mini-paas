import { RESERVED_SLUGS } from "../constants/slugs.js";
import { ValidationError } from "../errors/validation.error.js";
import { slugify } from "../utils/slugify.js";

const slugError = (message: string) => new ValidationError([{ path: "slug", message }]);

/** Uses the explicit slug, or derives one from the name. */
export function resolveSlug(explicit: string | undefined, name: string): string {
  const slug = explicit ?? slugify(name);
  if (!slug) throw slugError("could not be derived from name; provide a slug");
  return slug;
}

/** Like resolveSlug, but also rejects reserved slugs, since app slugs become hostnames. */
export function resolveAppSlug(explicit: string | undefined, name: string): string {
  const slug = resolveSlug(explicit, name);
  if (RESERVED_SLUGS.has(slug)) {
    throw slugError(`"${slug}" is reserved; provide a different slug`);
  }
  return slug;
}
