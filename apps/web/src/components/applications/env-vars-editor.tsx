"use client";

import type { ApplicationDto, EnvVarDto } from "@minipaas/contracts";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isApiError } from "@/lib/api/api-error";
import { deploy } from "@/lib/api/deployments";
import { saveEnvVars } from "@/lib/api/env-vars";
import {
  type EnvRow,
  envChanged,
  issuesByRow,
  MAX_VARIABLES,
  newNameProblem,
  rowsFrom,
  toEnvInput,
} from "@/lib/format/env-vars";
import { redeployImage } from "@/lib/format/source";
import { ErrorNotice } from "../ui/error-notice";
import { useToast } from "../ui/toast";
import styles from "./env-vars-editor.module.css";

interface EnvVarsEditorProps {
  app: ApplicationDto;
  variables: EnvVarDto[];
  /** Set when the viewer can't change this app (not the owner): the list is read-only. */
  readOnlyReason?: string;
  /** A deployment is running: saving still works, deploying waits for it. */
  deploying: boolean;
}

const EMPTY_NEW = { name: "", value: "", secret: false };

/**
 * Plain values are editable; secrets are write-only (Replace sets a new value, the old one
 * is never shown). Saving replaces the whole set, then deploys when the app can be deployed.
 */
export function EnvVarsEditor({ app, variables, readOnlyReason, deploying }: EnvVarsEditorProps) {
  const router = useRouter();
  const toast = useToast();
  const [rows, setRows] = useState<EnvRow[]>(() => rowsFrom(variables));
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState(EMPTY_NEW);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // A never-deployed app, or a GitHub app without a deployed build, only saves.
  const image = app.latestDeployment ? redeployImage(app) : null;
  const deploysOnSave = image !== null && !deploying;
  const dirty = envChanged(variables, rows);
  const readOnly = Boolean(readOnlyReason);

  const update = (name: string, change: Partial<EnvRow>) =>
    setRows((current) => current.map((row) => (row.name === name ? { ...row, ...change } : row)));
  const remove = (name: string) => setRows((current) => current.filter((r) => r.name !== name));

  function add() {
    const name = draft.name.trim();
    const problem = newNameProblem(
      name,
      rows.map((r) => r.name),
    );
    if (problem) {
      setDraftError(problem);
      return;
    }
    setRows((current) => [
      ...current,
      { name, secret: draft.secret, value: draft.value, keep: false },
    ]);
    setDraft(EMPTY_NEW);
    setDraftError(null);
    setAdding(false);
  }

  function discard() {
    setRows(rowsFrom(variables));
    setRowErrors({});
    setError(null);
  }

  async function save() {
    setPending(true);
    setRowErrors({});
    setError(null);
    try {
      await saveEnvVars(app.id, toEnvInput(rows));
    } catch (err) {
      setPending(false);
      if (isApiError(err) && err.issues.length > 0) {
        const byRow = issuesByRow(rows, err.issues);
        setRowErrors(byRow);
        setError(byRow[""] ?? "Fix the highlighted variables, then save again.");
      } else {
        setError(isApiError(err) ? err.message : "Couldn't save the variables.");
      }
      return;
    }

    if (!deploysOnSave) {
      setPending(false);
      toast.ok(
        deploying ? "Saved. They apply with the next deploy" : "Saved",
        "Environment variables",
      );
      router.refresh();
      return;
    }
    try {
      await deploy(app.id, app.source.type === "GITHUB" ? { image: image! } : {});
      toast.ok("Saved. Deployment queued", app.slug);
      router.push(`/apps/${app.id}`);
      router.refresh();
    } catch (err) {
      // The variables are saved either way; only the deploy didn't start.
      toast.ok("Saved. They apply with the next deploy", "Environment variables");
      if (!(isApiError(err) && err.code === "DEPLOYMENT_IN_PROGRESS")) {
        setError(
          isApiError(err)
            ? `Saved, but the deploy didn't start: ${err.message}`
            : "Saved, but the deploy didn't start.",
        );
      }
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <section id="environment" className="card stack" aria-labelledby="env-heading">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div className="stack" style={{ gap: 4 }}>
          <h2 id="env-heading" className="section-title">
            Environment variables
          </h2>
          <p className="muted small">
            Plain values are editable. Secrets are write-only and can&apos;t be revealed.
          </p>
        </div>
        {!readOnly && (
          <button
            type="button"
            className="button"
            data-size="sm"
            onClick={() => setAdding(true)}
            disabled={adding || rows.length >= MAX_VARIABLES}
          >
            Add variable
          </button>
        )}
      </div>

      <div className={styles.list}>
        {rows.length === 0 && !adding && (
          <p className={`${styles.empty} muted small`}>
            No variables yet.
            {readOnly ? "" : " Add one to pass settings or credentials to the app."}
          </p>
        )}
        {rows.map((row) => (
          <EnvVarRow
            key={row.name}
            row={row}
            readOnly={readOnly}
            error={rowErrors[row.name]}
            onChange={(change) => update(row.name, change)}
            onRemove={() => remove(row.name)}
          />
        ))}
        {adding && (
          <div className={styles.addRow}>
            <div className="field">
              <input
                className="input mono"
                placeholder="KEY_NAME"
                aria-label="New variable name"
                aria-invalid={draftError ? true : undefined}
                aria-describedby={draftError ? "new-env-error" : undefined}
                spellCheck={false}
                autoFocus
                value={draft.name}
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value.toUpperCase() }))}
              />
              {draftError && (
                <p id="new-env-error" className="field-error">
                  {draftError}
                </p>
              )}
            </div>
            <input
              className="input mono"
              placeholder="Value"
              aria-label="New variable value"
              type={draft.secret ? "password" : "text"}
              autoComplete={draft.secret ? "new-password" : "off"}
              spellCheck={false}
              value={draft.value}
              onChange={(e) => setDraft((d) => ({ ...d, value: e.target.value }))}
            />
            <label className="check">
              <input
                type="checkbox"
                checked={draft.secret}
                onChange={(e) => setDraft((d) => ({ ...d, secret: e.target.checked }))}
              />
              <span>Secret</span>
            </label>
            <div className="row" style={{ flexWrap: "nowrap" }}>
              <button type="button" className="button" data-size="sm" onClick={add}>
                Add
              </button>
              <button
                type="button"
                className="button"
                data-size="sm"
                data-variant="ghost"
                onClick={() => {
                  setAdding(false);
                  setDraft(EMPTY_NEW);
                  setDraftError(null);
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      <ErrorNotice message={error} />
      <div className={styles.foot}>
        <span className="hint">
          {readOnlyReason ??
            (deploying
              ? "A deployment is running: saved changes apply with the next deploy."
              : "Changes take effect with a new deployment.")}
        </span>
        {!readOnly && (
          <>
            <button type="button" className="button" onClick={discard} disabled={!dirty || pending}>
              Discard changes
            </button>
            <button
              type="button"
              className="button"
              data-variant="primary"
              onClick={save}
              disabled={!dirty || pending}
            >
              {pending ? "Saving…" : deploysOnSave ? "Save and deploy" : "Save"}
            </button>
          </>
        )}
      </div>
    </section>
  );
}

interface EnvVarRowProps {
  row: EnvRow;
  readOnly: boolean;
  error?: string;
  onChange: (change: Partial<EnvRow>) => void;
  onRemove: () => void;
}

function EnvVarRow({ row, readOnly, error, onChange, onRemove }: EnvVarRowProps) {
  const errorId = error ? `env-${row.name}-error` : undefined;
  let value;
  if (row.secret && row.keep) {
    value = (
      <span className={`mono ${styles.masked}`} aria-label={`${row.name} is set`}>
        ••••••••
      </span>
    );
  } else if (readOnly) {
    value = <span className="mono">{row.value || <span className="muted">(empty)</span>}</span>;
  } else {
    value = (
      <input
        className="input mono"
        aria-label={`Value for ${row.name}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        type={row.secret ? "password" : "text"}
        placeholder={row.secret ? "New secret value" : undefined}
        // Replace just opened this field: put the cursor in it.
        autoFocus={row.secret && row.value === ""}
        autoComplete={row.secret ? "new-password" : "off"}
        spellCheck={false}
        value={row.value}
        onChange={(e) => onChange({ value: e.target.value })}
      />
    );
  }

  return (
    <div className={styles.row}>
      <div className={styles.name}>
        <span className="mono">{row.name}</span>
        {row.secret && <span className="chip">Secret</span>}
      </div>
      <div className={styles.value}>{value}</div>
      {!readOnly && (
        <div className={styles.actions}>
          {row.secret && row.keep && (
            <button
              type="button"
              className="button"
              data-size="sm"
              onClick={() => onChange({ keep: false, value: "" })}
            >
              Replace
            </button>
          )}
          <button
            type="button"
            className="button"
            data-size="sm"
            data-variant="ghost"
            onClick={onRemove}
            aria-label={`Remove ${row.name}`}
          >
            Remove
          </button>
        </div>
      )}
      {error && (
        <p id={errorId} className={`field-error ${styles.error}`}>
          {error}
        </p>
      )}
    </div>
  );
}
