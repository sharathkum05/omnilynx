import {
  PRIORITIES,
  type Priority,
  type Status,
  type Ticket,
  type TicketCount,
  type TicketType,
} from "./api";

const ticketNumber = (id: string) => Number(id.slice(2));

/** The API calls it t_001. People see SUP-1. */
export const ticketKey = (id: string) => `SUP-${ticketNumber(id)}`;

/** Stand for an empty field in filters and swimlanes. */
export const UNASSIGNED = "unassigned";
export const NO_PRIORITY = "none";

export interface Filters {
  q: string;
  status: Status[];
  priority: (Priority | typeof NO_PRIORITY)[];
  type: TicketType[];
  assignee: string[];
}

export const NO_FILTERS: Filters = { q: "", status: [], priority: [], type: [], assignee: [] };

export const UNRESOLVED: Filters = { ...NO_FILTERS, status: ["open", "in_progress"] };

export const hasFilters = ({ q, ...lists }: Filters) =>
  q.trim() !== "" || Object.values(lists).some((list) => list.length > 0);

export function filterParams({ q, ...lists }: Filters): URLSearchParams {
  const params = new URLSearchParams();
  if (q.trim()) params.set("q", q.trim());
  for (const [name, values] of Object.entries(lists)) {
    for (const value of values) params.append(name, value);
  }
  return params;
}

const allows = <T>(list: T[], value: T) => list.length === 0 || list.includes(value);

/** Choices within one filter widen the result; separate filters narrow it. */
export const matchesFilters = (ticket: Ticket, filters: Filters) =>
  allows(filters.status, ticket.status) &&
  allows(filters.priority, ticket.priority ?? NO_PRIORITY) &&
  allows(filters.type, ticket.type) &&
  allows(filters.assignee, ticket.assignee ?? UNASSIGNED);

export const matchesSearch = (ticket: Ticket, q: string) =>
  [ticketKey(ticket.id), ticket.subject, ticket.body, ticket.customer_email, ...ticket.tags]
    .join("\n")
    .toLowerCase()
    .includes(q.trim().toLowerCase());

export type SortColumn =
  | "type"
  | "key"
  | "subject"
  | "status"
  | "priority"
  | "assignee"
  | "customer"
  | "received";

export interface Sort {
  column: SortColumn;
  descending: boolean;
}

const priorityRank = (priority: Priority | null) =>
  priority ? PRIORITIES.indexOf(priority) : PRIORITIES.length;

/** The API's inbox order: unresolved, then most severe, then longest wait. */
export function inboxOrder(a: Ticket, b: Ticket): number {
  const [x, y] = [a, b].map((ticket) => [
    Number(ticket.status === "resolved"),
    priorityRank(ticket.priority),
    ticket.created_at,
    ticketNumber(ticket.id),
  ]);
  const differs = x.findIndex((value, index) => value !== y[index]);
  return differs < 0 ? 0 : x[differs] < y[differs] ? -1 : 1;
}

export const total = (counts: TicketCount[], where: (row: TicketCount) => boolean = () => true) =>
  counts.reduce((sum, row) => (where(row) ? sum + row.count : sum), 0);

export const ticketTotal = (count: number) =>
  `${count.toLocaleString()} ${count === 1 ? "ticket" : "tickets"}`;
