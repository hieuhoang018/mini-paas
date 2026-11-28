"use client";

import { CheckCircle2, CircleAlert, X } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import styles from "./toast.module.css";

type ToastTone = "ok" | "failed";

interface Toast {
  id: number;
  title: string;
  detail?: string;
  tone: ToastTone;
}

interface ToastApi {
  /** Short confirmation, e.g. toast.ok("Deployment queued", "dep_1a2b3c"). */
  ok: (title: string, detail?: string) => void;
  /** Failure with the API's message as detail. */
  failed: (title: string, detail?: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);
const TIMEOUT_MS = 5000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((all) => all.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (tone: ToastTone, title: string, detail?: string) => {
      const id = Date.now() + Math.random();
      setToasts((all) => [...all.slice(-3), { id, title, detail, tone }]);
      setTimeout(() => dismiss(id), TIMEOUT_MS);
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({
      ok: (title, detail) => push("ok", title, detail),
      failed: (title, detail) => push("failed", title, detail),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <ol className={styles.region} aria-live="polite" aria-label="Notifications">
        {toasts.map((t) => (
          <li key={t.id} className={styles.toast} data-tone={t.tone}>
            {t.tone === "ok" ? <CheckCircle2 size={16} /> : <CircleAlert size={16} />}
            <div className={styles.text}>
              <p className={styles.title}>{t.title}</p>
              {t.detail && <p className={styles.detail}>{t.detail}</p>}
            </div>
            <button
              type="button"
              className="button"
              data-variant="ghost"
              data-size="sm"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss"
            >
              <X size={14} />
            </button>
          </li>
        ))}
      </ol>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}
