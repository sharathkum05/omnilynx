import {
  ChevronDown,
  ChevronsUp,
  CircleHelp,
  Equal,
  Inbox,
  Minus,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { Priority, Status, TicketType } from "../api";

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

export const TYPE_LABELS: Record<TicketType, string> = {
  incident: "Incident",
  question: "Question",
  request: "Request",
};

const PRIORITY_ICONS: Record<Priority, LucideIcon> = {
  high: ChevronsUp,
  medium: Equal,
  low: ChevronDown,
};

const TYPE_ICONS: Record<TicketType, LucideIcon> = {
  incident: Zap,
  question: CircleHelp,
  request: Inbox,
};

export function StatusLozenge({ status }: { status: Status }) {
  return <span className={`lozenge ${status}`}>{STATUS_LABELS[status]}</span>;
}

/** Each level has its own shape, so priority never depends on color alone. */
export function PriorityLabel({
  priority,
  iconOnly,
}: {
  priority: Priority | null;
  iconOnly?: boolean;
}) {
  const Icon = priority ? PRIORITY_ICONS[priority] : Minus;
  const label = priority ? PRIORITY_LABELS[priority] : "Not set";
  return (
    <span className="icon-label" title={iconOnly ? `Priority: ${label}` : undefined}>
      <Icon className={`priority ${priority ?? "none"}`} size={17} aria-hidden />
      <span className={iconOnly ? "sr-only" : undefined}>
        {iconOnly && "Priority: "}
        {label}
      </span>
    </span>
  );
}

export function TypeLabel({ type, iconOnly }: { type: TicketType; iconOnly?: boolean }) {
  const Icon = TYPE_ICONS[type];
  return (
    <span className="icon-label" title={iconOnly ? TYPE_LABELS[type] : undefined}>
      <span className={`type-icon ${type}`} aria-hidden>
        <Icon size={11} strokeWidth={2.75} />
      </span>
      <span className={iconOnly ? "sr-only" : undefined}>{TYPE_LABELS[type]}</span>
    </span>
  );
}

export function Tags({ tags }: { tags: string[] }) {
  if (tags.length === 0) return null;
  return (
    <span className="tags">
      {tags.map((tag) => (
        <span className="tag" key={tag}>
          {tag}
        </span>
      ))}
    </span>
  );
}
