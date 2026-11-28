import { CircleAlert } from "lucide-react";

/** Inline failure message; announced to screen readers when it appears. */
export function ErrorNotice({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className="notice" data-tone="failed" role="alert">
      <CircleAlert size={16} aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}
