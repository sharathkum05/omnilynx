import type { Ticket } from "../api";
import { PriorityBadge, STATUS_LABELS } from "./labels";

const shortDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

interface Props {
  tickets: Ticket[] | null;
  failed: boolean;
  selectedId?: string;
  onSelect: (ticket: Ticket) => void;
  onClearFilters?: () => void;
}

export function TicketList({ tickets, failed, selectedId, onSelect, onClearFilters }: Props) {
  if (tickets === null) return failed ? null : <p className="placeholder">Loading tickets…</p>;

  if (tickets.length === 0) {
    return (
      <div className="placeholder">
        <p>{onClearFilters ? "No tickets match these filters." : "No tickets yet."}</p>
        {onClearFilters && <button onClick={onClearFilters}>Clear filters</button>}
      </div>
    );
  }

  return (
    <>
      <p className="count" role="status">
        {tickets.length} {tickets.length === 1 ? "ticket" : "tickets"}
      </p>
      <ul className="tickets">
        {tickets.map((ticket) => (
          <li key={ticket.id}>
            <button
              className={`ticket ${ticket.status}`}
              aria-current={ticket.id === selectedId}
              onClick={() => onSelect(ticket)}
            >
              <span className="ticket-subject">{ticket.subject}</span>
              <PriorityBadge priority={ticket.priority} />
              <span className="ticket-meta">
                {ticket.customer_email} · {shortDate.format(new Date(ticket.created_at))}
              </span>
              <span className="ticket-status">{STATUS_LABELS[ticket.status]}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
