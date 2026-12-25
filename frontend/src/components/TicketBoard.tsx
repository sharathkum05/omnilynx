import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  rectIntersection,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { PRIORITIES, STATUSES, TYPES, type Status, type Ticket, type TicketChanges } from "../api";
import { age } from "../age";
import { ticketKey, UNASSIGNED } from "../tickets";
import { useWorkspace } from "../workspace";
import { PriorityLabel, STATUS_LABELS, Tags, TypeLabel } from "./labels";
import { Avatar, useAgentName } from "./ui/Avatar";

export type GroupBy = "none" | "assignee" | "priority" | "type";

interface Lane {
  id: string;
  title: ReactNode;
  /** What a ticket gets when it is dropped in this lane. */
  changes: TicketChanges;
  tickets: Ticket[];
}

interface DropData {
  status: Status;
  changes: TicketChanges;
}

const collision: CollisionDetection = (args) => {
  const underPointer = pointerWithin(args);
  // There is no pointer when dragging with the keyboard.
  return underPointer.length ? underPointer : rectIntersection(args);
};

/** Arrow keys jump to the next column or swimlane, not a few pixels at a time. */
const jumpToColumn: KeyboardCoordinateGetter = (event, { context }) => {
  const from = context.collisionRect;
  const direction = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  }[event.code];
  if (!direction || !from) return;
  event.preventDefault();

  const current = context.over && context.droppableRects.get(context.over.id);
  const start = current ?? from;
  const [dx, dy] = direction;
  const next = [...context.droppableRects.values()]
    .filter((rect) =>
      dx
        ? (rect.left - start.left) * dx > 1 && Math.abs(rect.top - start.top) < 2
        : (rect.top - start.top) * dy > 1 && Math.abs(rect.left - start.left) < 2,
    )
    .sort(
      (a, b) =>
        Math.abs(a.left - start.left) +
        Math.abs(a.top - start.top) -
        Math.abs(b.left - start.left) -
        Math.abs(b.top - start.top),
    )[0];
  return next && { x: next.left + 8, y: next.top + 8 };
};

interface Props {
  tickets: Ticket[];
  groupBy: GroupBy;
}

/** A column per status, optionally split into swimlanes. Dropping a card updates the ticket. */
export function TicketBoard({ tickets, groupBy }: Props) {
  const { update } = useWorkspace();
  const lanes = useLanes(tickets, groupBy);
  const [dragged, setDragged] = useState<Ticket | null>(null);
  const [closed, setClosed] = useState<string[]>([]);

  const sensors = useSensors(
    // A short distance or press first, so a click still opens the ticket and a
    // swipe still scrolls.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: jumpToColumn,
      // Enter opens the ticket, so only Space picks it up.
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space", "Enter"] },
    }),
  );

  const place = (over: { data: { current?: unknown } } | null) =>
    over ? STATUS_LABELS[(over.data.current as DropData).status] : "no column";
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${ticketKey(String(active.id))}.`,
    onDragOver: ({ over }) => `Over ${place(over)}.`,
    onDragEnd: ({ active, over }) => `Dropped ${ticketKey(String(active.id))} on ${place(over)}.`,
    onDragCancel: ({ active }) => `Cancelled moving ${ticketKey(String(active.id))}.`,
  };

  function drop(target: DropData | undefined) {
    if (dragged && target) {
      const wanted: TicketChanges = { ...target.changes, status: target.status };
      const changes = Object.fromEntries(
        Object.entries(wanted).filter(([field, value]) => dragged[field as keyof Ticket] !== value),
      );
      if (Object.keys(changes).length) update(dragged, changes);
    }
    setDragged(null);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            "Press Enter to open the ticket. Press Space to pick it up, arrow keys to choose a column, Space to drop, Escape to cancel.",
        },
      }}
      onDragStart={({ active }) =>
        setDragged(tickets.find((ticket) => ticket.id === active.id) ?? null)
      }
      onDragEnd={({ over }) => drop(over?.data.current as DropData | undefined)}
      onDragCancel={() => setDragged(null)}
    >
      <div className="board">
        <div className="board-row board-heads">
          {STATUSES.map((status) => (
            <h2 key={status}>
              {STATUS_LABELS[status]}
              <span className="badge">{tickets.filter((t) => t.status === status).length}</span>
            </h2>
          ))}
        </div>
        {lanes.map((lane) => {
          const open = !closed.includes(lane.id);
          return (
            <section key={lane.id} className="lane">
              {lane.title && (
                <button
                  className="lane-title"
                  aria-expanded={open}
                  onClick={() =>
                    setClosed(open ? [...closed, lane.id] : closed.filter((id) => id !== lane.id))
                  }
                >
                  <ChevronDown size={16} aria-hidden />
                  {lane.title}
                  <span className="muted">
                    {lane.tickets.length} {lane.tickets.length === 1 ? "ticket" : "tickets"}
                  </span>
                </button>
              )}
              {open && (
                <div className="board-row">
                  {STATUSES.map((status) => (
                    <Column key={status} lane={lane} status={status} />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
      {/* Outside the page: its container query would offset the fixed position. */}
      {createPortal(
        <DragOverlay>{dragged && <CardFace ticket={dragged} lifted />}</DragOverlay>,
        document.body,
      )}
    </DndContext>
  );
}

function useLanes(tickets: Ticket[], groupBy: GroupBy): Lane[] {
  const { agents } = useWorkspace();
  const name = useAgentName();
  switch (groupBy) {
    case "none":
      return [{ id: "all", title: null, changes: {}, tickets }];
    case "assignee":
      return [...agents.map((agent) => agent.id), null].map((assignee) => ({
        id: assignee ?? UNASSIGNED,
        title: (
          <span className="icon-label">
            <Avatar agentId={assignee} /> {name(assignee)}
          </span>
        ),
        changes: { assignee },
        tickets: tickets.filter((ticket) => ticket.assignee === assignee),
      }));
    case "priority": {
      const lanes: Lane[] = PRIORITIES.map((priority) => ({
        id: priority,
        title: <PriorityLabel priority={priority} />,
        changes: { priority },
        tickets: tickets.filter((ticket) => ticket.priority === priority),
      }));
      const unset = tickets.filter((ticket) => ticket.priority === null);
      if (unset.length) {
        const title = <PriorityLabel priority={null} />;
        lanes.push({ id: "unset", title, changes: {}, tickets: unset });
      }
      return lanes;
    }
    case "type":
      return TYPES.map((type) => ({
        id: type,
        title: <TypeLabel type={type} />,
        changes: { type },
        tickets: tickets.filter((ticket) => ticket.type === type),
      }));
  }
}

function Column({ lane, status }: { lane: Lane; status: Status }) {
  const data: DropData = { status, changes: lane.changes };
  const { setNodeRef, isOver } = useDroppable({ id: `${lane.id}/${status}`, data });
  const cards = lane.tickets.filter((ticket) => ticket.status === status);
  return (
    <ul
      ref={setNodeRef}
      className={isOver ? "board-column drop-target" : "board-column"}
      aria-label={STATUS_LABELS[status]}
    >
      {cards.map((ticket) => (
        <Card key={ticket.id} ticket={ticket} />
      ))}
    </ul>
  );
}

function Card({ ticket }: { ticket: Ticket }) {
  const { open } = useWorkspace();
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({ id: ticket.id });
  return (
    <li>
      <div
        id={`ticket-${ticket.id}`}
        ref={setNodeRef}
        className={isDragging ? "card-slot dragging" : "card-slot"}
        {...attributes}
        {...listeners}
        onClick={() => open(ticket.id)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !isDragging) open(ticket.id);
          else listeners?.onKeyDown?.(event);
        }}
      >
        <CardFace ticket={ticket} />
      </div>
    </li>
  );
}

function CardFace({ ticket, lifted }: { ticket: Ticket; lifted?: boolean }) {
  const name = useAgentName();
  return (
    <div className={lifted ? "card lifted" : "card"}>
      <span className="card-subject">{ticket.subject}</span>
      <Tags tags={ticket.tags} />
      <span className="card-footer">
        <TypeLabel type={ticket.type} iconOnly />
        <span className={ticket.status === "resolved" ? "key done" : "key"}>
          {ticketKey(ticket.id)}
        </span>
        <span className="card-age">{age(ticket.created_at)}</span>
        <PriorityLabel priority={ticket.priority} iconOnly />
        <span title={name(ticket.assignee)}>
          <Avatar agentId={ticket.assignee} />
          <span className="sr-only">{name(ticket.assignee)}</span>
        </span>
      </span>
    </div>
  );
}
