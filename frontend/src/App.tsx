import { Plus } from "lucide-react";
import { Toast } from "radix-ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  errorText,
  listAgents,
  listTickets,
  updateTicket,
  type Agent,
  type Ticket,
  type TicketChanges,
} from "./api";
import { AppSidebar } from "./components/AppSidebar";
import { CreateDialog } from "./components/CreateDialog";
import { FilterBar } from "./components/FilterBar";
import { agentOptions } from "./components/pickers";
import { Summary } from "./components/Summary";
import { TicketBoard, type GroupBy } from "./components/TicketBoard";
import { TicketDialog } from "./components/TicketDialog";
import { TicketList } from "./components/TicketList";
import { Avatar } from "./components/ui/Avatar";
import { Picker } from "./components/ui/menus";
import { go, useRoute, type View } from "./route";
import { filterTickets, inboxOrder, NO_FILTERS, ticketKey, type Filters } from "./tickets";
import { WorkspaceContext } from "./workspace";

const TITLES: Record<View, string> = { summary: "Summary", board: "Board", list: "List" };
const ME_KEY = "ticket-triage-agent";

export function App() {
  const { view, ticketId } = useRoute();
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [chosenAgent, setChosenAgent] = useState(() => localStorage.getItem(ME_KEY));
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saves, setSaves] = useState(0);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [groupBy, setGroupBy] = useState<GroupBy>("none");
  const [creating, setCreating] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const me = agents.find((agent) => agent.id === chosenAgent)?.id ?? agents[0]?.id ?? "";

  const load = useCallback(async () => {
    try {
      const [loadedTickets, loadedAgents] = await Promise.all([listTickets(), listAgents()]);
      setTickets(loadedTickets);
      setAgents(loadedAgents);
      setLoadError("");
    } catch (error) {
      setLoadError(errorText(error));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // The change shows at once and is saved behind it. Saves go out one at a
  // time, so two quick changes to a ticket can't arrive in the wrong order.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const pending = useRef(new Map<string, number>());
  const update = useCallback(
    (ticket: Ticket, changes: TicketChanges): Promise<boolean> => {
      const replace = (change: (current: Ticket) => Ticket) =>
        setTickets(
          (all) => all && all.map((other) => (other.id === ticket.id ? change(other) : other)),
        );
      const waiting = (step: number) => {
        const count = (pending.current.get(ticket.id) ?? 0) + step;
        pending.current.set(ticket.id, count);
        return count;
      };

      replace((current) => ({ ...current, ...changes }));
      waiting(1);
      const save = queue.current.then(async () => {
        try {
          const saved = await updateTicket(ticket.id, changes, me);
          // A newer change is already on screen, so keep that one.
          if (waiting(-1) === 0) replace(() => saved);
          setSaves((count) => count + 1);
          return true;
        } catch (error) {
          waiting(-1);
          setSaveError(`${ticketKey(ticket.id)} wasn't changed. ${errorText(error)}`);
          await load(); // back to what the server has
          return false;
        }
      });
      queue.current = save;
      return save;
    },
    [load, me],
  );

  const open = useCallback((id: string) => go(view, id), [view]);
  const workspace = useMemo(
    () => ({ agents, me, saves, update, open }),
    [agents, me, saves, update, open],
  );

  const openTicket = tickets?.find((ticket) => ticket.id === ticketId);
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
  const shown = filterTickets(tickets ?? [], activeFilters).sort(inboxOrder);

  function renderView() {
    if (tickets === null) return loadError ? null : <p className="empty">Loading tickets…</p>;
    if (view === "summary") {
      return (
        <Summary
          tickets={tickets}
          onShow={(next) => {
            setFilters(next);
            go("list");
          }}
        />
      );
    }
    return (
      <>
        <FilterBar
          filters={activeFilters}
          count={shown.length}
          searchRef={searchRef}
          onChange={setFilters}
          board={view === "board" ? { groupBy, onGroupBy: setGroupBy } : undefined}
        />
        {shown.length === 0 ? (
          <p className="empty">
            {tickets.length
              ? "No tickets match these filters."
              : "No tickets yet. Choose Create to add one."}
          </p>
        ) : view === "board" ? (
          <TicketBoard tickets={shown} groupBy={groupBy} />
        ) : (
          <TicketList tickets={shown} />
        )}
      </>
    );
  }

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
                <Plus size={17} aria-hidden /> Create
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
                {loadError} <button onClick={load}>Try again</button>
              </div>
            )}
            {renderView()}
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
              setTickets((all) => [...(all ?? []), ticket]);
              open(ticket.id);
            }}
          />
        )}

        <Toast.Root
          className="toast"
          type="foreground"
          duration={8000}
          open={saveError !== ""}
          onOpenChange={(isOpen) => !isOpen && setSaveError("")}
        >
          <Toast.Description>{saveError}</Toast.Description>
          <Toast.Close>Dismiss</Toast.Close>
        </Toast.Root>
        <Toast.Viewport className="toasts" />
      </Toast.Provider>
    </WorkspaceContext>
  );
}
