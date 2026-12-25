import { useState } from "react";
import { STATUSES, type Status, type Ticket } from "../api";
import { age } from "../age";
import { PriorityLabel, StatusLabel } from "./labels";

interface Props {
  tickets: Ticket[];
  selectedId?: string;
  onSelect: (ticket: Ticket) => void;
  onMove: (ticket: Ticket, status: Status) => void;
}

/** One column per status. Dragging a card to another column changes its status. */
export function TicketBoard({ tickets, selectedId, onSelect, onMove }: Props) {
  const [dragged, setDragged] = useState<Ticket | null>(null);
  const [target, setTarget] = useState<Status | null>(null);

  function endDrag() {
    setDragged(null);
    setTarget(null);
  }

  return (
    <div className="board">
      {STATUSES.map((status) => {
        const cards = tickets.filter((ticket) => ticket.status === status);
        const canDrop = dragged !== null && dragged.status !== status;
        return (
          <section
            key={status}
            className={canDrop && target === status ? "board-column drop-target" : "board-column"}
            onDragOver={(event) => {
              if (!canDrop) return;
              event.preventDefault(); // allows the drop
              setTarget(status);
            }}
            onDrop={(event) => {
              event.preventDefault();
              if (dragged && canDrop) onMove(dragged, status);
              endDrag();
            }}
          >
            <h2>
              <StatusLabel status={status} /> <span className="muted">{cards.length}</span>
            </h2>
            <ul>
              {cards.map((ticket) => (
                // The whole card opens on click. The button inside does the
                // same for keyboards, and its click bubbles up to the card.
                <li
                  key={ticket.id}
                  className={ticket.id === selectedId ? "card selected" : "card"}
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.setData("text/plain", ticket.id); // Firefox needs data
                    event.dataTransfer.effectAllowed = "move";
                    setDragged(ticket);
                  }}
                  onDragEnd={endDrag}
                  onClick={() => onSelect(ticket)}
                >
                  <button id={`row-${ticket.id}`} aria-current={ticket.id === selectedId}>
                    {ticket.subject}
                  </button>
                  {ticket.tags.length > 0 && (
                    <span className="tags">
                      {ticket.tags.map((tag) => (
                        <span className="tag" key={tag}>
                          {tag}
                        </span>
                      ))}
                    </span>
                  )}
                  <span className="card-footer">
                    <PriorityLabel priority={ticket.priority} />
                    <span>{age(ticket.created_at)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
