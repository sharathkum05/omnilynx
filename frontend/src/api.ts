export const STATUSES = ["open", "in_progress", "resolved"] as const;
export const PRIORITIES = ["urgent", "high", "medium", "low"] as const;

export type Status = (typeof STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];

export interface Ticket {
  id: string;
  customer_email: string;
  subject: string;
  body: string;
  created_at: string;
  status: Status;
  priority: Priority | null;
  tags: string[];
}

export interface Filters {
  status: Status | "";
  priority: Priority | "";
  q: string;
}

export type NewTicket = Pick<Ticket, "customer_email" | "subject" | "body">;
export type TicketChanges = Partial<Pick<Ticket, "status" | "priority" | "tags">>;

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

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...options,
      headers: options.body ? { "Content-Type": "application/json" } : undefined,
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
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

export function listTickets(filters: Filters, signal: AbortSignal) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) {
    if (value) params.set(name, value);
  }
  return request<Ticket[]>(`/tickets?${params}`, { signal });
}

export const createTicket = (ticket: NewTicket) =>
  request<Ticket>("/tickets", { method: "POST", body: JSON.stringify(ticket) });

export const updateTicket = (id: string, changes: TicketChanges) =>
  request<Ticket>(`/tickets/${id}`, { method: "PATCH", body: JSON.stringify(changes) });

export const suggestTriage = (id: string) =>
  request<Suggestion>(`/tickets/${id}/suggest`, { method: "POST" });
