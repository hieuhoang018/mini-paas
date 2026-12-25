import type { MeDto } from "@minipaas/contracts";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Sidebar } from "@/components/shell/sidebar";
import { isApiError } from "@/lib/api/api-error";
import { SIGN_IN_PATH } from "@/lib/api/http";
import { getMe } from "@/lib/api/platform";
import styles from "./layout.module.css";

/** Every dashboard page needs a session; without one, go to sign-in. */
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  let me: MeDto | null;
  try {
    me = await getMe();
  } catch (err) {
    if (isApiError(err) && err.status === 401) redirect(SIGN_IN_PATH);
    // The shell still renders when the API is down, so pages can show their own error.
    me = null;
  }

  return (
    <>
      <Sidebar me={me} />
      <div className={styles.main}>{children}</div>
    </>
  );
}
