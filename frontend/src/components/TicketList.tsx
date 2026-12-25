import type { Ticket } from "../api";
import { age } from "../age";
import { PriorityLabel, StatusLabel } from "./labels";

interface Props {
  tickets: Ticket[];
  selectedId?: string;
  onSelect: (ticket: Ticket) => void;
}

export function TicketList({ tickets, selectedId, onSelect }: Props) {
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
              <span className="col-tags">
                {ticket.tags.map((tag) => (
                  <span className="tag" key={tag}>
                    {tag}
                  </span>
                ))}
              </span>
              <span className="col-status">
                <StatusLabel status={ticket.status} />
              </span>
              <span className="col-age">{age(ticket.created_at)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
