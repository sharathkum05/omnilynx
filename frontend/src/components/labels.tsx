import type { Priority, Status } from "../api";

export const STATUS_LABELS: Record<Status, string> = {
  open: "Open",
  in_progress: "In progress",
  resolved: "Resolved",
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  urgent: "Urgent",
  high: "High",
  medium: "Medium",
  low: "Low",
};

export function PriorityBadge({ priority }: { priority: Priority | null }) {
  return (
    <span className={`priority ${priority ?? "none"}`}>
      {priority ? PRIORITY_LABELS[priority] : "No priority"}
    </span>
  );
}
