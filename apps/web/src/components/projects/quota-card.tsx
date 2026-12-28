import type { ProjectQuotaDto } from "@minipaas/contracts";
import { quotaPercent, quotaRows } from "@/lib/format/limits";
import styles from "./quota-card.module.css";

/** Share at which a bar turns amber: the next deploy may not fit. */
const NEARLY_FULL = 90;

/** Project settings: CPU, memory, and apps used of the project's limits. */
export function QuotaCard({ quota }: { quota: ProjectQuotaDto }) {
  return (
    <section className="card" aria-labelledby="quota-heading">
      <h2 id="quota-heading" className="section-title" style={{ marginBottom: 16 }}>
        Resource quota
      </h2>
      <div className={styles.rows}>
        {quotaRows(quota).map((row) => {
          const percent = quotaPercent(row.used, row.limit);
          return (
            <div key={row.label} className={styles.row}>
              <div className={styles.label}>
                <span>{row.label}</span>
                <span className="mono">{row.text}</span>
              </div>
              <div
                className={styles.track}
                role="meter"
                aria-label={row.label}
                aria-valuemin={0}
                aria-valuemax={row.limit}
                aria-valuenow={Math.min(row.used, row.limit)}
                aria-valuetext={row.text}
              >
                <div
                  className={styles.fill}
                  data-full={percent >= NEARLY_FULL || undefined}
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
      <p className="hint" style={{ marginTop: 16 }}>
        Counts apps that have been deployed. A deploy needs room for the new version while the old
        one keeps running.
      </p>
    </section>
  );
}
