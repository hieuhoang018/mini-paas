"use client";

import type { MeDto } from "@minipaas/contracts";
import { LogOut } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { signOut } from "@/lib/api/auth";
import { SIGN_IN_PATH } from "@/lib/api/http";
import { signInHandle } from "@/lib/format/access";
import styles from "./sidebar.module.css";

/** Sidebar footer identity. GitHub sign-in opens a small menu with Sign out; dev mode has none. */
export function UserMenu({ me }: { me: MeDto | null }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!me) {
    return (
      <div className={styles.user}>
        <span className={styles.avatar} aria-hidden="true">
          ?
        </span>
        <span className={`muted ${styles.userEmail}`}>Not connected</span>
      </div>
    );
  }

  const identity = (
    <>
      <span className={styles.avatar} aria-hidden="true">
        {me.name.slice(0, 1).toUpperCase()}
      </span>
      <span className={styles.userText}>
        <span className={styles.userName}>
          {me.name}
          {me.authMode === "dev" ? (
            <span className={styles.dev}>Dev mode</span>
          ) : (
            me.role === "ADMIN" && <span className={styles.role}>Admin</span>
          )}
        </span>
        <span className={`muted ${styles.userEmail}`}>
          {me.authMode === "dev" ? "Everyone is the local admin" : signInHandle(me.githubLogin)}
        </span>
      </span>
    </>
  );

  if (me.authMode === "dev") return <div className={styles.user}>{identity}</div>;

  async function onSignOut() {
    setPending(true);
    try {
      await signOut();
    } finally {
      // Even if the request failed, the sign-in page is the right place to land.
      window.location.assign(`${SIGN_IN_PATH}?signed_out=1`);
    }
  }

  return (
    <div className={styles.menuRoot} ref={root}>
      {open && (
        <div id={menuId} className={styles.menu} role="menu" aria-label="Account">
          <div className={styles.menuHead}>
            <span className={styles.userName}>{me.name}</span>
            <span className="muted small">{signInHandle(me.githubLogin)}</span>
          </div>
          <button
            type="button"
            role="menuitem"
            className={styles.menuItem}
            onClick={onSignOut}
            disabled={pending}
          >
            <LogOut size={14} aria-hidden="true" />
            {pending ? "Signing out…" : "Sign out"}
          </button>
        </div>
      )}
      <button
        type="button"
        className={`${styles.user} ${styles.userButton}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        {identity}
      </button>
    </div>
  );
}
