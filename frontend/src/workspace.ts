import { createContext, useContext } from "react";
import type { Agent } from "./api";
import type { TicketStore } from "./store";

interface Workspace extends TicketStore {
  agents: Agent[];
  /** ID of the agent using the app. */
  me: string;
  /** Tickets can be read but not changed. */
  readOnly: boolean;
  /** Goes up when the agent asks to try loading again. */
  reloads: number;
  open: (ticketId: string) => void;
  /** Nothing could be loaded. Shown at the top of the page. */
  onLoadError: (error: unknown) => void;
  /** One action failed. Shown over the page, wherever it is scrolled to. */
  notify: (message: string) => void;
}

export const WorkspaceContext = createContext<Workspace | null>(null);

export function useWorkspace(): Workspace {
  const workspace = useContext(WorkspaceContext);
  if (!workspace) throw new Error("useWorkspace must be used inside WorkspaceContext");
  return workspace;
}
