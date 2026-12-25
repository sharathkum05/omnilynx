import type { Priority, Status } from "../api";

export const STATUS_LABELS: Record<Status, string> = {
  open: "Open",
  in_progress: "In progress",
  resolved: "Resolved",
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

/** Colored bars plus the word, so priority never depends on color alone. */
export function PriorityLabel({ priority }: { priority: Priority | null }) {
  return (
    <span className={`priority ${priority ?? "none"}`}>
      <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true">
        <rect x="0" y="8" width="3" height="4" />
        <rect x="5" y="4" width="3" height="8" />
        <rect x="10" y="0" width="3" height="12" />
      </svg>
      {priority ? PRIORITY_LABELS[priority] : "Not set"}
    </span>
  );
}

export function StatusLabel({ status }: { status: Status }) {
  return <span className={`status ${status}`}>{STATUS_LABELS[status]}</span>;
}
