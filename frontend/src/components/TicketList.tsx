import type { Ticket } from "../api";
import { PriorityLabel, StatusLabel } from "./labels";

/** How long ago the ticket arrived, in the largest whole unit. */
function age(createdAt: string): string {
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(createdAt)) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 day" : `${days} days`;
}

interface Props {
  tickets: Ticket[] | null;
  failed: boolean;
  selectedId?: string;
  onSelect: (ticket: Ticket) => void;
  onClearFilters?: () => void;
}

export function TicketList({ tickets, failed, selectedId, onSelect, onClearFilters }: Props) {
  if (tickets === null) return failed ? null : <p className="empty">Loading tickets…</p>;

  if (tickets.length === 0) {
    return (
      <div className="empty">
        <p>
          {onClearFilters
            ? "No tickets match these filters."
            : "No tickets yet. Create one with New ticket."}
        </p>
        {onClearFilters && <button onClick={onClearFilters}>Clear filters</button>}
      </div>
    );
  }

  return (
    <div className="list">
      <div className="row columns" aria-hidden="true">
        <span className="col-priority">Priority</span>
        <span className="col-subject">Subject</span>
        <span className="col-customer">Customer</span>
        <span className="col-tags">Tags</span>
        <span className="col-status">Status</span>
        <span className="col-age">Received</span>
      </div>
      <ul>
        {tickets.map((ticket) => (
          <li key={ticket.id}>
            <button
              id={`row-${ticket.id}`}
              className={`row ticket ${ticket.status}`}
              aria-current={ticket.id === selectedId}
              onClick={() => onSelect(ticket)}
            >
              <span className="col-priority">
                <PriorityLabel priority={ticket.priority} />
              </span>
              <span className="col-subject">
                <span className="subject">{ticket.subject}</span>
                <span className="excerpt">{ticket.body}</span>
              </span>
              <span className="col-customer">{ticket.customer_email}</span>
              <span className="col-tags">{ticket.tags.join(", ")}</span>
              <span className="col-status">
                <StatusLabel status={ticket.status} />
              </span>
              <span className="col-age">{age(ticket.created_at)} ago</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
