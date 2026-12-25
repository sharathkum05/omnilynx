import { PRIORITIES, type Priority, type Status, type Ticket, type TicketType } from "./api";

/** The API calls it t_001. People see SUP-1. */
export const ticketKey = (id: string) => `SUP-${Number(id.slice(2))}`;

/** Stands for "no assignee" in filters and swimlanes. */
export const UNASSIGNED = "unassigned";

export interface Filters {
  q: string;
  status: Status[];
  priority: Priority[];
  type: TicketType[];
  assignee: string[];
}

export const NO_FILTERS: Filters = { q: "", status: [], priority: [], type: [], assignee: [] };

export const hasFilters = ({ q, ...lists }: Filters) =>
  q.trim() !== "" || Object.values(lists).some((list) => list.length > 0);

const allows = <T>(list: T[], value: T) => list.length === 0 || list.includes(value);

/** Choices within one filter widen the result; separate filters narrow it. */
export function filterTickets(tickets: Ticket[], filters: Filters): Ticket[] {
  const q = filters.q.trim().toLowerCase();
  return tickets.filter(
    (ticket) =>
      allows(filters.status, ticket.status) &&
      (filters.priority.length === 0 ||
        (ticket.priority !== null && filters.priority.includes(ticket.priority))) &&
      allows(filters.type, ticket.type) &&
      allows(filters.assignee, ticket.assignee ?? UNASSIGNED) &&
      [ticketKey(ticket.id), ticket.subject, ticket.body, ticket.customer_email, ...ticket.tags]
        .join("\n")
        .toLowerCase()
        .includes(q),
  );
}

export const priorityRank = (priority: Priority | null) =>
  priority ? PRIORITIES.indexOf(priority) : PRIORITIES.length;

/** Same order as the API: unresolved, most severe, then longest wait. */
export const inboxOrder = (a: Ticket, b: Ticket) =>
  Number(a.status === "resolved") - Number(b.status === "resolved") ||
  priorityRank(a.priority) - priorityRank(b.priority) ||
  a.created_at.localeCompare(b.created_at) ||
  a.id.localeCompare(b.id);
