import { vi } from "vitest";

/** Shared router double; tests import it after `vi.mock("next/navigation", ...)`. */
export const router = { push: vi.fn(), refresh: vi.fn(), replace: vi.fn(), back: vi.fn() };
export const navigationMock = () => ({
  useRouter: () => router,
  usePathname: () => "/",
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
});
