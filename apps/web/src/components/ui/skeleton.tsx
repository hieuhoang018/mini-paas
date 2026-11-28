/** Placeholder blocks in the shape of what's loading. */
export function Skeleton({
  height = 16,
  width = "100%",
}: {
  height?: number;
  width?: number | string;
}) {
  return <div className="skeleton" style={{ height, width }} aria-hidden="true" />;
}

export function PageSkeleton() {
  return (
    <div className="content" aria-busy="true" aria-label="Loading">
      <div className="stack">
        <Skeleton height={32} width="40%" />
        <Skeleton height={16} width="60%" />
        <Skeleton height={140} />
        <Skeleton height={220} />
      </div>
    </div>
  );
}
