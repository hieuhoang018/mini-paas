import type { DeploymentDayDto } from "@minipaas/contracts";
import { chartMax, dayLabel, dayText } from "@/lib/format/overview";
import styles from "./deployment-chart.module.css";

/**
 * Finished deployments per UTC day, ready below failed. Failed segments are hatched as well as
 * red, so the two never rely on colour alone; each day has a tooltip and the numbers are in a
 * table for screen readers.
 */
export function DeploymentChart({ days }: { days: DeploymentDayDto[] }) {
  const max = chartMax(days);
  const pct = (n: number) => `${(n / max) * 100}%`;
  const ticks = [0, Math.floor((days.length - 1) / 2), days.length - 1];
  return (
    <figure className={styles.figure}>
      <div className={styles.legend} aria-hidden="true">
        <span>
          <i className={styles.swatch} data-kind="ready" /> Ready
        </span>
        <span>
          <i className={styles.swatch} data-kind="failed" /> Failed
        </span>
      </div>
      <div className={styles.plot} aria-hidden="true">
        <span className={styles.max}>{max}</span>
        <div className={styles.bars}>
          {days.map((day) => (
            <div key={day.date} className={styles.day} tabIndex={0}>
              <div className={styles.stack}>
                {day.failed > 0 && (
                  <span
                    className={styles.segment}
                    data-kind="failed"
                    style={{ height: pct(day.failed) }}
                  />
                )}
                {day.ready > 0 && (
                  <span
                    className={styles.segment}
                    data-kind="ready"
                    style={{ height: pct(day.ready) }}
                  />
                )}
              </div>
              <span className={styles.tooltip} role="tooltip">
                <strong>{dayLabel(day.date)}</strong>
                {dayText(day)}
              </span>
            </div>
          ))}
        </div>
        <div className={styles.axis}>
          {days.map((day, i) => (
            <span key={day.date}>{ticks.includes(i) ? dayLabel(day.date) : ""}</span>
          ))}
        </div>
      </div>
      <table className="sr-only">
        <caption>Finished deployments per day</caption>
        <thead>
          <tr>
            <th>Day</th>
            <th>Ready</th>
            <th>Failed</th>
          </tr>
        </thead>
        <tbody>
          {days.map((day) => (
            <tr key={day.date}>
              <td>{dayLabel(day.date)}</td>
              <td>{day.ready}</td>
              <td>{day.failed}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
