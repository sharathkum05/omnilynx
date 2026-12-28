import {
  ExclamationTriangleIcon,
  InboxArrowDownIcon,
  QuestionMarkCircleIcon,
} from "@heroicons/react/16/solid";
import {
  Bars2Icon,
  ChevronDoubleUpIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  MinusIcon,
} from "@heroicons/react/20/solid";
import type { ComponentType, SVGProps } from "react";
import type { Priority, Status, TicketType } from "../api";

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

export const TYPE_LABELS: Record<TicketType, string> = {
  incident: "Incident",
  question: "Question",
  request: "Request",
};

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

const PRIORITY_ICONS: Record<Priority, Icon> = {
  urgent: ChevronDoubleUpIcon,
  high: ChevronUpIcon,
  medium: Bars2Icon,
  low: ChevronDownIcon,
};

const TYPE_ICONS: Record<TicketType, Icon> = {
  incident: ExclamationTriangleIcon,
  question: QuestionMarkCircleIcon,
  request: InboxArrowDownIcon,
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
  const Icon = priority ? PRIORITY_ICONS[priority] : MinusIcon;
  const label = priority ? PRIORITY_LABELS[priority] : "Not set";
  return (
    <span className="icon-label" title={iconOnly ? `Priority: ${label}` : undefined}>
      <Icon className={`priority size-5 ${priority ?? "none"}`} />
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
      <span className="type-icon" aria-hidden>
        <Icon className="size-4" />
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
