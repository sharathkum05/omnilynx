import { createContext, useContext } from "react";
import type { Agent, Ticket, TicketChanges } from "./api";

interface Workspace {
  agents: Agent[];
  /** ID of the agent using the app. */
  me: string;
  /** Goes up after every save, so activity feeds know when to reload. */
  saves: number;
  update: (ticket: Ticket, changes: TicketChanges) => Promise<boolean>;
  open: (ticketId: string) => void;
}

export const WorkspaceContext = createContext<Workspace | null>(null);

export function useWorkspace(): Workspace {
  const workspace = useContext(WorkspaceContext);
  if (!workspace) throw new Error("useWorkspace must be used inside WorkspaceContext");
  return workspace;
}
