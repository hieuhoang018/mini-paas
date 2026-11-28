import type { AuditEventDto } from "@minipaas/contracts";
import { History } from "lucide-react";
import { describeActor, describeEvent, eventTone } from "@/lib/format/audit";
import { EmptyState } from "../ui/empty-state";
import { RelativeTime } from "../ui/relative-time";
import styles from "./activity-list.module.css";

/** Who did what, newest first. Platform outcomes show "MiniPaaS" as the actor. */
export function ActivityList({ events }: { events: AuditEventDto[] }) {
  if (events.length === 0) {
    return (
      <EmptyState icon={<History size={20} aria-hidden="true" />}>
        Events appear here as deployments, deletions, and changes happen.
      </EmptyState>
    );
  }
  return (
    <ol className={styles.list}>
      {events.map((event) => (
        <li key={event.id} className={styles.row}>
          <span className="dot" data-tone={eventTone(event)} aria-hidden="true" />
          <span className={styles.what}>{describeEvent(event)}</span>
          <span className={`muted ${styles.who}`}>{describeActor(event)}</span>
          <span className={`mono muted ${styles.when}`}>
            <RelativeTime iso={event.createdAt} />
          </span>
        </li>
      ))}
    </ol>
  );
}
