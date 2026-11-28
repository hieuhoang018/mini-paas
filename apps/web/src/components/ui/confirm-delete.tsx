"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";
import { isApiError } from "@/lib/api/api-error";
import { ErrorNotice } from "./error-notice";

interface ConfirmDeleteProps {
  /** "application" or "project", used in the copy. */
  noun: string;
  slug: string;
  consequence: string;
  /** Why deleting isn't possible right now, if it isn't. */
  blockedReason?: string;
  onConfirm: (slug: string) => Promise<void>;
}

/** Deleting needs the slug typed out, mirroring the API's `?confirm=<slug>`. */
export function ConfirmDelete({
  noun,
  slug,
  consequence,
  blockedReason,
  onConfirm,
}: ConfirmDeleteProps) {
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputId = `confirm-delete-${noun}`;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await onConfirm(typed);
    } catch (err) {
      setError(isApiError(err) ? err.message : `Couldn't delete this ${noun}.`);
      setPending(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit} aria-label={`Delete ${noun}`}>
      <p className="small" style={{ margin: 0 }}>
        {consequence} Type <code>{slug}</code> to confirm.
      </p>
      {blockedReason && (
        <p className="small muted" style={{ margin: 0 }}>
          {blockedReason}
        </p>
      )}
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <label htmlFor={inputId} className="sr-only">
          Type {slug} to confirm
        </label>
        <input
          id={inputId}
          className="input mono"
          placeholder={`Type ${slug} to confirm`}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          disabled={Boolean(blockedReason) || pending}
        />
        <button
          type="submit"
          className="button"
          data-variant="danger"
          disabled={Boolean(blockedReason) || typed !== slug || pending}
        >
          {pending && <Loader2 size={14} className="spin" aria-hidden="true" />}
          {pending ? "Deleting…" : `Delete ${noun}`}
        </button>
      </div>
      <ErrorNotice message={error} />
    </form>
  );
}
