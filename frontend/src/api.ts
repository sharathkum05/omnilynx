export const STATUSES = ["open", "in_progress", "resolved"] as const;
export const PRIORITIES = ["urgent", "high", "medium", "low"] as const;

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
  /** What set the priority. Null once a person picks another one. */
  priority_source: "llm" | "rules" | null;
  type: TicketType;
  /** An agent's ID, or null when unassigned. */
  assignee: string | null;
  tags: string[];
}

export interface TicketPage {
  tickets: Ticket[];
  /** Asks for the page after this one. Null on the last page. */
  next_cursor: string | null;
}

/** How many tickets share this status, priority, type and assignee. */
export interface TicketCount
  extends Pick<Ticket, "status" | "priority" | "type" | "assignee"> {
  count: number;
}

export interface Activity {
  id: number;
  ticket_id: string;
  subject: string;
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
  /** Why the LLM wasn't used, when it wasn't. */
  fallback_reason: string | null;
  /** How long the LLM call took, if there was one. */
  duration_ms: number | null;
  /** What the LLM's answer cost in dollars. Null when the rules decided or it wasn't saved. */
  cost_usd: number | null;
}

/** How a new ticket got its priority and tags. */
export interface Decision extends Suggestion {
  ticket_id: string;
  subject: string;
  created_at: string;
}

export interface AiSettings {
  prompt: string;
  default_prompt: string;
  fixed_prompt: string;
  model: string;
  timeout_seconds: number;
  has_key: boolean;
  rules: { priority: Priority; when: string; examples: string[] }[];
}

export interface AiTestResult {
  /** Null when the LLM couldn't answer; `fallback_reason` says why. */
  llm: Suggestion | null;
  fallback_reason: string | null;
  duration_ms: number | null;
  rules: Suggestion;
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
  method?: "POST" | "PATCH" | "PUT";
  body?: unknown;
  /** The agent making the change, for the ticket's history. */
  agent?: string;
  signal?: AbortSignal;
}

async function request<T>(
  path: string,
  { method, body, agent, signal }: RequestOptions = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      signal,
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

/** The page at /100k reads the same things from a second database. */
export const isLargePage = /^\/100k\/?$/i.test(location.pathname);
const TICKETS = isLargePage ? "/100k/tickets" : "/tickets";

export const listTickets = (params: string, signal: AbortSignal) =>
  request<TicketPage>(`${TICKETS}?${params}`, { signal });

export const ticketCounts = (params: string, signal: AbortSignal) =>
  request<TicketCount[]>(`${TICKETS}/counts?${params}`, { signal });

export const getTicket = (id: string) => request<Ticket>(`${TICKETS}/${encodeURIComponent(id)}`);

export const listAgents = () => request<Agent[]>("/agents");

export const createTicket = (ticket: NewTicket) =>
  request<Ticket>("/tickets", { method: "POST", body: ticket });

export const updateTicket = (id: string, changes: TicketChanges, agent: string) =>
  request<Ticket>(`/tickets/${id}`, { method: "PATCH", body: changes, agent });

export const suggestTriage = (id: string) =>
  request<Suggestion>(`/tickets/${id}/suggest`, { method: "POST" });

export const ticketActivity = (id: string) => request<Activity[]>(`${TICKETS}/${id}/activity`);

export const recentActivity = () => request<Activity[]>("/activity?limit=12");

export const addComment = (id: string, body: string, agent: string) =>
  request<Activity>(`/tickets/${id}/comments`, { method: "POST", body: { body }, agent });

export const aiSettings = () => request<AiSettings>("/ai");

export const aiDecisions = () => request<Decision[]>("/ai/decisions");

export const savePrompt = (prompt: string) =>
  request<AiSettings>("/ai/prompt", { method: "PUT", body: { prompt } });

export const testPrompt = (test: { subject: string; body: string; prompt: string }) =>
  request<AiTestResult>("/ai/test", { method: "POST", body: test });
