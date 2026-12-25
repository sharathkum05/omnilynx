export const STATUSES = ["open", "in_progress", "resolved"] as const;
export const PRIORITIES = ["high", "medium", "low"] as const;

export const TYPES = ["incident", "question", "request"] as const;

export type Status = (typeof STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];

export type TicketType = (typeof TYPES)[number];

export interface Agent {
  id: string;
  name: string;
}

export interface Ticket {
  id: string;
  customer_email: string;
  subject: string;
  body: string;
  created_at: string;
  status: Status;
  priority: Priority | null;
  type: TicketType;
  /** An agent's ID, or null when unassigned. */
  assignee: string | null;
  tags: string[];
}

export interface Activity {
  id: number;
  ticket_id: string;
  kind: "created" | "comment" | "change";
  actor: string | null;
  created_at: string;
  body: string | null;
  field: keyof TicketChanges | null;
  old_value: string | null;
  new_value: string | null;
}

export type NewTicket = Pick<Ticket, "customer_email" | "subject" | "body">;
export type TicketChanges = Partial<
  Pick<Ticket, "subject" | "status" | "priority" | "type" | "assignee" | "tags">
>;

export interface Suggestion {
  priority: Priority;
  tags: string[];
  source: "llm" | "rules";
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

/** Text for any failure. Field errors are included, for places with no form. */
export function errorText(error: unknown): string {
  if (!(error instanceof ApiError)) return "Something went wrong. Please try again.";
  const details = Object.values(error.fields);
  return details.length ? details.join(". ") : error.message;
}

interface RequestOptions {
  method?: "POST" | "PATCH";
  body?: unknown;
  /** The agent making the change, for the ticket's history. */
  agent?: string;
}

async function request<T>(path: string, { method, body, agent }: RequestOptions = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...(agent && { "X-Agent": agent }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Can't reach the server. Check that it is running and try again.");
  }

  // A crash or a proxy error may not be JSON.
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    throw new ApiError(
      data?.error?.message ?? `The server returned an error (${response.status}).`,
      data?.error?.fields,
    );
  }
  return data;
}

export const listTickets = () => request<Ticket[]>("/tickets");

export const listAgents = () => request<Agent[]>("/agents");

export const createTicket = (ticket: NewTicket) =>
  request<Ticket>("/tickets", { method: "POST", body: ticket });

export const updateTicket = (id: string, changes: TicketChanges, agent: string) =>
  request<Ticket>(`/tickets/${id}`, { method: "PATCH", body: changes, agent });

export const suggestTriage = (id: string) =>
  request<Suggestion>(`/tickets/${id}/suggest`, { method: "POST" });

export const ticketActivity = (id: string) => request<Activity[]>(`/tickets/${id}/activity`);

export const recentActivity = () => request<Activity[]>("/activity?limit=12");

export const addComment = (id: string, body: string, agent: string) =>
  request<Activity>(`/tickets/${id}/comments`, { method: "POST", body: { body }, agent });
