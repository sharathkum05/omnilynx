import type { Agent } from "./api";
import { UNASSIGNED, UNRESOLVED, type Filters } from "./tickets";

/** A named set of filters for the list. */
export interface Queue {
  id: string;
  title: string;
  filters: Filters;
}

const assignedTo = (id: string): Filters => ({ ...UNRESOLVED, assignee: [id] });

/** The unresolved work each agent starts from. */
export const mainQueues = (me: string): Queue[] => [
  { id: "mine", title: "Assigned to me", filters: assignedTo(me) },
  { id: "unassigned", title: "Unassigned", filters: assignedTo(UNASSIGNED) },
  { id: "high", title: "High priority", filters: { ...UNRESOLVED, priority: ["high"] } },
];

/** One queue per person on the team, including the agent using the app. */
export const teamQueues = (agents: Agent[]): Queue[] =>
  agents.map(({ id, name }) => ({ id: `agent-${id}`, title: name, filters: assignedTo(id) }));

const key = ({ q, ...lists }: Filters) =>
  JSON.stringify([q.trim(), ...Object.values(lists).map((values) => [...values].sort())]);

/**
 * The queue with exactly these filters, if there is one. "Assigned to me" and the
 * agent's own row under Team have the same filters, so the one they chose wins.
 */
export function matchingQueue(queues: Queue[], filters: Filters, chosenId?: string) {
  const matches = queues.filter((queue) => key(queue.filters) === key(filters));
  return matches.find(({ id }) => id === chosenId) ?? matches[0];
}
