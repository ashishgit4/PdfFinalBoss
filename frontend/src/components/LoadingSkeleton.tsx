export function LoadingSkeleton({ label, layout = "panel" }: {
  label: string;
  layout?: "panel" | "page" | "result";
}) {
  return (
    <div className={`loading-skeleton loading-skeleton--${layout}`} role="status">
      <span className="loading-skeleton-label">{label}</span>
      <div className="loading-skeleton-shapes" aria-hidden="true">
        <div className="loading-skeleton-bar" />
        <div className="loading-skeleton-bar loading-skeleton-bar--short" />
        {layout === "page" && <div className="loading-skeleton-block" />}
      </div>
    </div>
  );
}
