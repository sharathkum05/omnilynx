import {
  DndContext,
  DragOverlay,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
} from "@dnd-kit/core";
import { ChevronDownIcon, PlusIcon } from "@heroicons/react/16/solid";
import { Fragment, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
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
import { cn } from "../lib/utils";
import { useTicketPages } from "../pages";
import { usePreloader } from "../preloader";
import {
  inboxOrder,
  NO_PRIORITY,
  ticketKey,
  ticketTotal,
  total,
  UNASSIGNED,
  type Filters,
} from "../tickets";
import { useWorkspace } from "../workspace";
import {
  PRIORITY_LABELS,
  PriorityLabel,
  STATUS_LABELS,
  Tags,
  TYPE_LABELS,
  TypeLabel,
} from "./labels";
import { ShowMore } from "./ShowMore";
import { Avatar, useAgentName } from "./ui/Avatar";
import { DropLine, KanbanCard, KanbanColumn, KanbanHeading } from "./ui/kanban-board";

const PAGE_SIZE = 20;
/** Smaller when grouped, so the next swimlane stays within reach. */
const LANE_PAGE_SIZE = 5;

export type GroupBy = "none" | "assignee" | "priority" | "type";

interface Lane {
  id: string;
  /** Plain text, for screen readers. */
  name: string;
  title: ReactNode;
  /** What a ticket gets when it is dropped in this lane. */
  changes: TicketChanges;
  /** Null when the filters leave this lane empty. */
  filters: Filters | null;
  counts: TicketCount[];
}

interface DropData {
  status: Status;
  lane: Lane;
}

const STEPS: Record<string, { status?: number; lane?: number }> = {
  ArrowLeft: { status: -1 },
  ArrowRight: { status: 1 },
  ArrowUp: { lane: -1 },
  ArrowDown: { lane: 1 },
};

/** Only the fields that would be different, or null when nothing would change. */
function difference(ticket: Ticket, wanted: TicketChanges): TicketChanges | null {
  const changes = Object.entries(wanted).filter(
    ([field, value]) => ticket[field as keyof Ticket] !== value,
  );
  return changes.length ? Object.fromEntries(changes) : null;
}

const placeName = ({ status, lane }: DropData) =>
  lane.name ? `${STATUS_LABELS[status]}, ${lane.name}` : STATUS_LABELS[status];

interface Props {
  filters: Filters;
  counts: TicketCount[];
  groupBy: GroupBy;
  onCreate: () => void;
}

/** A column per status, optionally split into swimlanes. Dropping a card updates the ticket. */
export function TicketBoard({ filters, counts, groupBy, onCreate }: Props) {
  const { tickets, update } = useWorkspace();
  const lanes = useLanes(filters, counts, groupBy);
  const [dragged, setDragged] = useState<Ticket | null>(null);
  const [closed, setClosed] = useState<string[]>([]);
  const [moved, setMoved] = useState("");
  const refocus = useRef<string | null>(null);
  const grouped = groupBy !== "none";

  // A card that changes column is a new element, so give it back the focus.
  useEffect(() => {
    if (!refocus.current) return;
    document.getElementById(`ticket-${refocus.current}`)?.focus();
    refocus.current = null;
  });

  const sensors = useSensors(
    // A short distance or press first, so a click still opens the ticket and a
    // swipe still scrolls.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
  );

  const place = (over: { data: { current?: unknown } } | null) =>
    over ? placeName(over.data.current as DropData) : "no column";
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${ticketKey(String(active.id))}.`,
    onDragOver: ({ over }) => `Over ${place(over)}.`,
    onDragEnd: ({ active, over }) => `Dropped ${ticketKey(String(active.id))} on ${place(over)}.`,
    onDragCancel: ({ active }) => `Cancelled moving ${ticketKey(String(active.id))}.`,
  };

  function drop(target: DropData | undefined) {
    const changes =
      dragged && target && difference(dragged, { ...target.lane.changes, status: target.status });
    if (changes) update(dragged, changes);
    setDragged(null);
  }

  /** Shift and an arrow key moves a card one column or swimlane. */
  function moveByKey(event: KeyboardEvent, ticket: Ticket, lane: Lane) {
    const step = event.shiftKey && STEPS[event.key];
    if (!step) return;
    event.preventDefault();

    const status = STATUSES[STATUSES.indexOf(ticket.status) + (step.status ?? 0)];
    let target = lane;
    if (step.lane) {
      const open = lanes.filter(
        ({ id, filters, changes }) =>
          id === lane.id || (filters && !closed.includes(id) && Object.keys(changes).length),
      );
      target = open[open.indexOf(lane) + step.lane];
    }
    const changes = status && target && difference(ticket, { ...target.changes, status });
    if (!changes) return;

    refocus.current = ticket.id;
    update(ticket, changes).then((saved) => {
      if (saved) {
        setMoved(`${ticketKey(ticket.id)} moved to ${placeName({ status, lane: target })}.`);
        return;
      }
      // The card goes back to its old column. Follow it, unless the agent has moved on.
      const active = document.activeElement;
      if (active === document.body || active?.id === `ticket-${ticket.id}`) {
        refocus.current = ticket.id;
      }
      setMoved("");
    });
  }

  const statusCount = (status: Status) => total(counts, (row) => row.status === status);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            "Press Enter to open the ticket. Press Shift and an arrow key to move it to another column or swimlane.",
        },
      }}
      onDragStart={({ active }) => setDragged(tickets.get(String(active.id)) ?? null)}
      onDragEnd={({ over }) => drop(over?.data.current as DropData | undefined)}
      onDragCancel={() => setDragged(null)}
    >
      <p className="sr-only" role="status">
        {moved}
      </p>
      <div className="board-scroll">
        <div className="board">
          {grouped && (
            <div className="board-row board-heads">
              {STATUSES.map((status) => (
                <KanbanHeading
                  key={status}
                  title={STATUS_LABELS[status]}
                  count={statusCount(status)}
                />
              ))}
            </div>
          )}
          {lanes.map((lane) => {
            const open = !closed.includes(lane.id);
            return (
              <section key={lane.id} className="lane" aria-label={lane.name || undefined}>
                {lane.title && (
                  <button
                    className="lane-title"
                    aria-expanded={open}
                    onClick={() =>
                      setClosed(open ? [...closed, lane.id] : closed.filter((id) => id !== lane.id))
                    }
                  >
                    <ChevronDownIcon className="size-4" aria-hidden />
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
                        size={grouped ? LANE_PAGE_SIZE : PAGE_SIZE}
                        dragged={dragged}
                        heading={
                          !grouped && (
                            <KanbanHeading
                              title={STATUS_LABELS[status]}
                              count={statusCount(status)}
                            />
                          )
                        }
                        // The API opens every new ticket as Open.
                        onCreate={!grouped && status === "open" ? onCreate : undefined}
                        onCardKeyDown={(event, ticket) => moveByKey(event, ticket, lane)}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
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
  const agentName = useAgentName();
  const inLane = (row: TicketCount, changes: TicketChanges) =>
    Object.entries(changes).every(([field, value]) => row[field as keyof TicketCount] === value);
  const lane = (id: string, name: string, title: ReactNode, changes: TicketChanges): Lane => ({
    id,
    name,
    title,
    changes,
    filters: groupBy === "none" ? filters : narrow(filters, groupBy, id),
    counts: counts.filter((row) => inLane(row, changes)),
  });

  switch (groupBy) {
    case "none":
      return [lane("all", "", null, {})];
    case "assignee":
      return [...agents.map((agent) => agent.id), null].map((assignee) =>
        lane(
          assignee ?? UNASSIGNED,
          agentName(assignee),
          <span className="icon-label">
            <Avatar agentId={assignee} /> {agentName(assignee)}
          </span>,
          { assignee },
        ),
      );
    case "priority": {
      const lanes = PRIORITIES.map((priority) =>
        lane(priority, PRIORITY_LABELS[priority], <PriorityLabel priority={priority} />, {
          priority,
        }),
      );
      const unset = lane(NO_PRIORITY, "Not set", <PriorityLabel priority={null} />, {
        priority: null,
      });
      // A priority can't be removed, so tickets can't be dropped in as "none".
      return total(unset.counts) ? [...lanes, { ...unset, changes: {} }] : lanes;
    }
    case "type":
      return TYPES.map((type) => lane(type, TYPE_LABELS[type], <TypeLabel type={type} />, { type }));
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

interface ColumnProps {
  lane: Lane;
  status: Status;
  size: number;
  heading: ReactNode;
  dragged: Ticket | null;
  onCreate?: () => void;
  onCardKeyDown: (event: KeyboardEvent, ticket: Ticket) => void;
}

function Column({ lane, status, size, heading, dragged, onCreate, onCardKeyDown }: ColumnProps) {
  const data: DropData = { status, lane };
  const { setNodeRef, isOver } = useDroppable({ id: `${lane.id}/${status}`, data });
  const pages = useTicketPages(lane.filters && { ...lane.filters, status: [status] }, size);
  const { rows, loading } = pages;
  usePreloader(rows === null);

  const changes = isOver && dragged && difference(dragged, { ...lane.changes, status });
  // Columns stay in inbox order, so a card lands by its priority, not where it is let go.
  const landing = changes ? { ...dragged, ...changes } : null;
  const landsBefore = landing && rows?.find((row) => inboxOrder(landing, row) < 0)?.id;

  return (
    <KanbanColumn
      ref={setNodeRef}
      label={placeName(data)}
      heading={heading}
      target={landing !== null}
      busy={loading}
      footer={
        <>
          <ShowMore pages={pages} />
          {onCreate && (
            <button className="quiet mt-2.5 w-full" onClick={onCreate}>
              <PlusIcon className="size-4" aria-hidden /> Add ticket
            </button>
          )}
        </>
      }
    >
      {rows?.map((ticket) => (
        <Fragment key={ticket.id}>
          {ticket.id === landsBefore && <DropLine />}
          <Card ticket={ticket} onKeyDown={onCardKeyDown} />
        </Fragment>
      ))}
      {landing && !landsBefore && <DropLine />}
      {rows === null && loading && <li className="p-1 text-muted-foreground">Loading tickets…</li>}
      {rows?.length === 0 && !loading && !landing && (
        <li className="p-1 text-[13px] text-muted-foreground">
          No {STATUS_LABELS[status].toLowerCase()} tickets
        </li>
      )}
    </KanbanColumn>
  );
}

interface CardProps {
  ticket: Ticket;
  onKeyDown: (event: KeyboardEvent, ticket: Ticket) => void;
}

function Card({ ticket, onKeyDown }: CardProps) {
  const { open } = useWorkspace();
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({ id: ticket.id });
  return (
    <li>
      <div
        id={`ticket-${ticket.id}`}
        ref={setNodeRef}
        className={cn("group cursor-pointer rounded-xl select-none", isDragging && "opacity-35")}
        {...attributes}
        {...listeners}
        onClick={() => open(ticket.id)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            open(ticket.id);
          } else onKeyDown(event, ticket);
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
    <KanbanCard lifted={lifted}>
      {ticket.tags.length > 0 && (
        <span className="mb-2">
          <Tags tags={ticket.tags} />
        </span>
      )}
      <span className="leading-5 font-semibold wrap-anywhere">{ticket.subject}</span>
      <span className="mt-1 line-clamp-2 text-[13px] leading-5 text-muted-foreground wrap-anywhere">
        {ticket.body}
      </span>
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
    </KanbanCard>
  );
}
