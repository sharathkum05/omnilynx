import { PlusIcon } from "@heroicons/react/16/solid";
import { Toast } from "radix-ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errorText, getTicket, listAgents, type Agent } from "./api";
import { AppSidebar } from "./components/AppSidebar";
import { CreateDialog } from "./components/CreateDialog";
import { agentOptions } from "./components/pickers";
import { Summary } from "./components/Summary";
import type { GroupBy } from "./components/TicketBoard";
import { TicketDialog } from "./components/TicketDialog";
import { Tickets } from "./components/Tickets";
import { Avatar } from "./components/ui/Avatar";
import { Picker } from "./components/ui/menus";
import { go, useRoute, type View } from "./route";
import { useTicketStore } from "./store";
import { NO_FILTERS, type Filters } from "./tickets";
import { WorkspaceContext } from "./workspace";

const TITLES: Record<View, string> = { summary: "Summary", board: "Board", list: "List" };
const ME_KEY = "ticket-triage-agent";

export function App() {
  const { view, ticketId } = useRoute();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [chosenAgent, setChosenAgent] = useState(() => localStorage.getItem(ME_KEY));
  const [reloads, setReloads] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);
  const [groupBy, setGroupBy] = useState<GroupBy>("none");
  const [creating, setCreating] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const me = agents.find((agent) => agent.id === chosenAgent)?.id ?? agents[0]?.id ?? "";
  const onLoadError = useCallback((error: unknown) => setLoadError(errorText(error)), []);
  const store = useTicketStore(me, setNotice);
  const { tickets, revision, receive } = store;

  useEffect(() => {
    listAgents().then(setAgents, onLoadError);
  }, [reloads, onLoadError]);

  const open = useCallback((id: string) => go(view, id), [view]);
  const workspace = useMemo(
    () => ({ ...store, agents, me, reloads, open, onLoadError, notify: setNotice }),
    [store, agents, me, reloads, open, onLoadError],
  );

  // A shared link can point to a ticket that no list has loaded.
  const openTicket = ticketId ? tickets.get(ticketId) : undefined;
  const missing = openTicket ? undefined : ticketId;
  useEffect(() => {
    if (!missing) return;
    let current = true;
    const since = revision();
    getTicket(missing).then(
      (ticket) => receive([ticket], since),
      (error) => current && setNotice(errorText(error)),
    );
    return () => {
      current = false;
    };
  }, [missing, reloads, revision, receive]);

  const dialogOpen = creating || openTicket !== undefined;

  // C creates a ticket and / searches, unless the agent is typing.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (dialogOpen || event.metaKey || event.ctrlKey || event.altKey) return;
      if (target.matches("input, textarea") || target.closest("[role=menu]")) return;
      if (event.key === "c") setCreating(true);
      else if (event.key === "/") searchRef.current?.focus();
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dialogOpen]);

  function changeView(next: View) {
    // The board shows every status, so a status filter would empty its columns.
    if (next === "board") setFilters((current) => ({ ...current, status: [] }));
    go(next);
  }

  // Back and Forward can also reach the board, so ignore a status filter there.
  const activeFilters: Filters = view === "board" ? { ...filters, status: [] } : filters;

  return (
    <WorkspaceContext value={workspace}>
      <Toast.Provider swipeDirection="right">
        <div className="shell">
          <AppSidebar view={view} onViewChange={changeView} onCreate={() => setCreating(true)} />

          {/* The key starts each view at the top, not at the last one's scroll position. */}
          <main key={view} className="page">
            <header className="page-header">
              <div>
                <p className="muted">Customer support</p>
                <h1>{TITLES[view]}</h1>
              </div>
              <button className="primary end" onClick={() => setCreating(true)}>
                <PlusIcon className="size-4" /> Create
              </button>
              {me && (
                <Picker
                  name="Working as"
                  className="me"
                  value={me}
                  options={agentOptions(agents)}
                  onChange={(id) => {
                    localStorage.setItem(ME_KEY, id);
                    setChosenAgent(id);
                  }}
                >
                  <Avatar agentId={me} size={34} />
                </Picker>
              )}
            </header>
            {loadError && (
              <div className="error" role="alert">
                {loadError}{" "}
                <button
                  onClick={() => {
                    setLoadError("");
                    setReloads((count) => count + 1);
                  }}
                >
                  Try again
                </button>
              </div>
            )}
            {view === "summary" ? (
              <Summary
                broken={loadError !== ""}
                onShow={(next) => {
                  setFilters(next);
                  go("list");
                }}
              />
            ) : (
              <Tickets
                filters={activeFilters}
                onFilters={setFilters}
                searchRef={searchRef}
                broken={loadError !== ""}
                board={view === "board" ? { groupBy, onGroupBy: setGroupBy } : undefined}
              />
            )}
          </main>
        </div>

        {openTicket && (
          <TicketDialog key={openTicket.id} ticket={openTicket} onClose={() => go(view)} />
        )}
        {creating && (
          <CreateDialog
            onCancel={() => setCreating(false)}
            onCreated={(ticket) => {
              setCreating(false);
              store.add(ticket);
              open(ticket.id);
            }}
          />
        )}

        <Toast.Root
          className="toast"
          type="foreground"
          duration={8000}
          open={notice !== ""}
          onOpenChange={(isOpen) => !isOpen && setNotice("")}
        >
          <Toast.Description>{notice}</Toast.Description>
          <Toast.Close>Dismiss</Toast.Close>
        </Toast.Root>
        <Toast.Viewport className="toasts" />
      </Toast.Provider>
    </WorkspaceContext>
  );
}
