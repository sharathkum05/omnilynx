import { ArrowRightIcon } from "@heroicons/react/16/solid";
import type { Activity, Priority, Status, TicketType } from "../api";
import { age } from "../age";
import { ticketKey } from "../tickets";
import { useWorkspace } from "../workspace";
import { PRIORITY_LABELS, STATUS_LABELS, TYPE_LABELS } from "./labels";
import { Avatar, useAgentName } from "./ui/Avatar";

export const fullDate = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

interface Props {
  entries: Activity[];
  /** Name the ticket in each entry, for feeds that cover several. */
  showTicket?: boolean;
}

export function ActivityFeed({ entries, showTicket }: Props) {
  const { open } = useWorkspace();
  const name = useAgentName();

  function valueText({ field }: Activity, value: string | null): string {
    if (field === "assignee") return name(value);
    if (value === null) return "None";
    if (field === "status") return STATUS_LABELS[value as Status];
    if (field === "priority") return PRIORITY_LABELS[value as Priority];
    if (field === "type") return TYPE_LABELS[value as TicketType];
    return value;
  }

  function action(entry: Activity): string {
    if (entry.kind === "created") return "Ticket received";
    if (entry.kind === "comment") return showTicket ? "commented on" : "commented";
    return `changed the ${entry.field}${showTicket ? " of" : ""}`;
  }

  return (
    <ul className="feed">
      {entries.map((entry) => (
        <li key={entry.id}>
          <Avatar agentId={entry.actor} size={30} />
          <div>
            <p>
              {entry.kind !== "created" && (
                <strong>{entry.actor ? name(entry.actor) : "Someone"} </strong>
              )}
              {action(entry)}{" "}
              {showTicket && (
                <button className="link" onClick={() => open(entry.ticket_id)}>
                  {ticketKey(entry.ticket_id)} {entry.subject}
                </button>
              )}{" "}
              <time
                className="muted"
                dateTime={entry.created_at}
                title={fullDate.format(new Date(entry.created_at))}
              >
                {age(entry.created_at)}
              </time>
            </p>
            {entry.kind === "comment" && <p className="comment">{entry.body}</p>}
            {entry.kind === "change" && (
              <p className="change">
                <span>{valueText(entry, entry.old_value)}</span>
                <ArrowRightIcon className="size-3.5" role="img" aria-hidden={false} aria-label="to" />
                <span>{valueText(entry, entry.new_value)}</span>
              </p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
