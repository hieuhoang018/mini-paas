import type { InputHTMLAttributes, ReactNode } from "react";

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "children"> {
  label: string;
  name: string;
  hint?: ReactNode;
  error?: string;
  /** Show the value in the code face (image references, paths, slugs). */
  mono?: boolean;
  suffix?: string;
}

export function Field({ label, name, hint, error, mono, suffix, ...input }: FieldProps) {
  const hintId = hint ? `${name}-hint` : undefined;
  const errorId = error ? `${name}-error` : undefined;
  const control = (
    <input
      id={name}
      name={name}
      className={mono ? "input mono" : "input"}
      aria-invalid={error ? true : undefined}
      aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
      {...input}
    />
  );
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      {suffix ? (
        <div className="row" style={{ flexWrap: "nowrap" }}>
          {control}
          <span className="muted small">{suffix}</span>
        </div>
      ) : (
        control
      )}
      {hint && (
        <p id={hintId} className="hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}
