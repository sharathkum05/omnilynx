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
import { ChevronDownIcon } from "@heroicons/react/16/solid";
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  PRIORITIES,
  STATUSES,
  TYPES,
  type Status,
  type Ticket,
  type TicketChanges,
  type TicketCount,
} from "../api";
import { age } from "../age";
import { useTicketPages } from "../pages";
import {
  NO_PRIORITY,
  ticketKey,
  ticketTotal,
  total,
  UNASSIGNED,
  type Filters,
} from "../tickets";
import { useWorkspace } from "../workspace";
import { PriorityLabel, STATUS_LABELS, Tags, TypeLabel } from "./labels";
import { ShowMore } from "./ShowMore";
import { Avatar, useAgentName } from "./ui/Avatar";

const PAGE_SIZE = 20;
/** Smaller when grouped, so the next swimlane stays within reach. */
const LANE_PAGE_SIZE = 5;

export type GroupBy = "none" | "assignee" | "priority" | "type";

interface Lane {
  id: string;
  title: ReactNode;
  /** What a ticket gets when it is dropped in this lane. */
  changes: TicketChanges;
  /** Null when the filters leave this lane empty. */
  filters: Filters | null;
  counts: TicketCount[];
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
  filters: Filters;
  counts: TicketCount[];
  groupBy: GroupBy;
}

/** A column per status, optionally split into swimlanes. Dropping a card updates the ticket. */
export function TicketBoard({ filters, counts, groupBy }: Props) {
  const { tickets, update } = useWorkspace();
  const lanes = useLanes(filters, counts, groupBy);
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
      onDragStart={({ active }) => setDragged(tickets.get(String(active.id)) ?? null)}
      onDragEnd={({ over }) => drop(over?.data.current as DropData | undefined)}
      onDragCancel={() => setDragged(null)}
    >
      <div className="board">
        <div className="board-row board-heads">
          {STATUSES.map((status) => (
            <h2 key={status}>
              {STATUS_LABELS[status]}
              <span className="badge">
                {total(counts, (row) => row.status === status).toLocaleString()}
              </span>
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
                  <ChevronDownIcon className="size-4" />
                  {lane.title}
                  <span className="muted">{ticketTotal(total(lane.counts))}</span>
                </button>
              )}
              {open && (
                <div className="board-row">
                  {STATUSES.map((status) => (
                    <Column
                      key={status}
                      lane={lane}
                      status={status}
                      size={groupBy === "none" ? PAGE_SIZE : LANE_PAGE_SIZE}
                    />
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

function useLanes(filters: Filters, counts: TicketCount[], groupBy: GroupBy): Lane[] {
  const { agents } = useWorkspace();
  const name = useAgentName();
  const inLane = (row: TicketCount, changes: TicketChanges) =>
    Object.entries(changes).every(([field, value]) => row[field as keyof TicketCount] === value);
  const lane = (id: string, title: ReactNode, changes: TicketChanges): Lane => ({
    id,
    title,
    changes,
    filters: groupBy === "none" ? filters : narrow(filters, groupBy, id),
    counts: counts.filter((row) => inLane(row, changes)),
  });

  switch (groupBy) {
    case "none":
      return [lane("all", null, {})];
    case "assignee":
      return [...agents.map((agent) => agent.id), null].map((assignee) =>
        lane(
          assignee ?? UNASSIGNED,
          <span className="icon-label">
            <Avatar agentId={assignee} /> {name(assignee)}
          </span>,
          { assignee },
        ),
      );
    case "priority": {
      const lanes = PRIORITIES.map((priority) =>
        lane(priority, <PriorityLabel priority={priority} />, { priority }),
      );
      const unset = lane(NO_PRIORITY, <PriorityLabel priority={null} />, { priority: null });
      // A priority can't be removed, so tickets can't be dropped in as "none".
      return total(unset.counts) ? [...lanes, { ...unset, changes: {} }] : lanes;
    }
    case "type":
      return TYPES.map((type) => lane(type, <TypeLabel type={type} />, { type }));
  }
}

/** Keep one value of a filter. Null when the agent has filtered that value out. */
function narrow(
  filters: Filters,
  field: "assignee" | "priority" | "type",
  value: string,
): Filters | null {
  const chosen: string[] = filters[field];
  return chosen.length && !chosen.includes(value) ? null : { ...filters, [field]: [value] };
}

function Column({ lane, status, size }: { lane: Lane; status: Status; size: number }) {
  const data: DropData = { status, changes: lane.changes };
  const { setNodeRef, isOver } = useDroppable({ id: `${lane.id}/${status}`, data });
  const pages = useTicketPages(lane.filters && { ...lane.filters, status: [status] }, size);
  return (
    <div ref={setNodeRef} className={isOver ? "board-column drop-target" : "board-column"}>
      <ul aria-label={STATUS_LABELS[status]} aria-busy={pages.loading}>
        {pages.rows?.map((ticket) => (
          <Card key={ticket.id} ticket={ticket} />
        ))}
      </ul>
      {pages.rows === null && pages.loading && <p className="muted">Loading…</p>}
      <ShowMore pages={pages} />
    </div>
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
