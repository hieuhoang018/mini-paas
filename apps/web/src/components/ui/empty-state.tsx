import type { ReactNode } from "react";

/** An empty list says what goes here and offers the action that fills it. */
export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      {icon}
      {title && (
        <h3 className="section-title" style={{ color: "var(--text)" }}>
          {title}
        </h3>
      )}
      <p>{children}</p>
      {action}
    </div>
  );
}
