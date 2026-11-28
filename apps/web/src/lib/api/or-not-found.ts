import { notFound } from "next/navigation";
import { isApiError } from "./api-error";

/**
 * For server pages: a missing (or someone else's, or malformed-id) resource renders the
 * 404 page instead of an error.
 */
export async function orNotFound<T>(request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (err) {
    if (isApiError(err) && (err.status === 404 || err.code === "VALIDATION_FAILED")) notFound();
    throw err;
  }
}
