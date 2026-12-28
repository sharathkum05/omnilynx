import {
  Bars3Icon,
  ChevronDoubleLeftIcon,
  ChevronDoubleRightIcon,
} from "@heroicons/react/20/solid";
import { PlusIcon } from "@heroicons/react/16/solid";
import { Toast } from "radix-ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errorText, getTicket, listAgents, type Agent } from "./api";
import { AppSidebar } from "./components/AppSidebar";
import { CreateDialog } from "./components/CreateDialog";
import { SearchDialog } from "./components/SearchDialog";
import { Summary } from "./components/Summary";
import type { GroupBy } from "./components/TicketBoard";
import { TicketDialog } from "./components/TicketDialog";
import { Tickets } from "./components/Tickets";
import { useSidebar } from "./components/ui/dashboard-sidebar";
import { hidePreloader, usePreloader } from "./preloader";
import { mainQueues, matchingQueue, teamQueues } from "./queues";
import { go, useRoute, VIEW_TITLES, type View } from "./route";
import { useTicketStore } from "./store";
import { NO_FILTERS, type Filters } from "./tickets";
import { WorkspaceContext } from "./workspace";

const ME_KEY = "ticket-triage-agent";

export function App() {
  const { view, ticketId } = useRoute();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [chosenAgent, setChosenAgent] = useState(() => localStorage.getItem(ME_KEY));
  const [reloads, setReloads] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [filters, setFilters] = useState(NO_FILTERS);
  const [chosenQueue, setChosenQueue] = useState<string>();
  const [groupBy, setGroupBy] = useState<GroupBy>("none");
  const [creating, setCreating] = useState(false);
  const [createdId, setCreatedId] = useState<string>();
  const [searching, setSearching] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const sidebar = useSidebar();

  const me = agents.find((agent) => agent.id === chosenAgent)?.id ?? agents[0]?.id ?? "";
  const onLoadError = useCallback((error: unknown) => setLoadError(errorText(error)), []);
  const store = useTicketStore(me, setNotice);
  const { tickets, revision, receive } = store;

  useEffect(() => {
    listAgents().then(setAgents, onLoadError);
  }, [reloads, onLoadError]);

  usePreloader(agents.length === 0);
  useEffect(() => {
    // The error and its Try again button are underneath.
    if (loadError) hidePreloader();
  }, [loadError]);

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

  const dialogOpen = creating || searching || openTicket !== undefined;

  // C creates a ticket and / filters this page, unless the agent is typing.
  // Command or Control K searches from anywhere.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      if (dialogOpen || event.altKey) return;
      if (event.metaKey || event.ctrlKey) {
        if (event.key !== "k") return;
        setSearching(true);
      } else if (target.matches("input, textarea") || target.closest("[role=menu]")) return;
      else if (event.key === "c") setCreating(true);
      else if (event.key === "/") searchRef.current?.focus();
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dialogOpen]);

  const queue =
    view === "list"
      ? matchingQueue([...mainQueues(me), ...teamQueues(agents)], filters, chosenQueue)
      : undefined;

  function changeView(next: View) {
    // From a queue, List means every ticket.
    if (next === "list" && queue) setFilters(NO_FILTERS);
    // The board shows every status, so a status filter would empty its columns.
    if (next === "board") setFilters((current) => ({ ...current, status: [] }));
    go(next);
  }

  function showInList(next: Filters) {
    setFilters(next);
    go("list");
  }

  // Back and Forward can also reach the board, so ignore a status filter there.
  const activeFilters: Filters = view === "board" ? { ...filters, status: [] } : filters;

  const ToggleIcon = sidebar.narrow
    ? Bars3Icon
    : sidebar.open
      ? ChevronDoubleLeftIcon
      : ChevronDoubleRightIcon;

  return (
    <WorkspaceContext value={workspace}>
      <Toast.Provider swipeDirection="right">
        <div className="flex h-dvh">
          <AppSidebar
            sidebar={sidebar}
            view={view}
            queue={queue}
            onView={changeView}
            onQueue={(chosen) => {
              setChosenQueue(chosen.id);
              showInList(chosen.filters);
            }}
            onSearch={() => setSearching(true)}
            onAgent={(id) => {
              localStorage.setItem(ME_KEY, id);
              setChosenAgent(id);
            }}
          />

          <main className="flex min-w-0 flex-1 flex-col">
            <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-card px-3 md:px-4">
              <button
                className="quiet icon-button"
                aria-label={sidebar.narrow ? undefined : "Sidebar"}
                aria-expanded={sidebar.open}
                aria-controls="sidebar"
                onClick={sidebar.toggle}
              >
                <ToggleIcon className="size-5" aria-hidden />
                {sidebar.narrow && "Menu"}
              </button>
              <p className="muted hidden md:block">Customer support</p>
              <span className="muted hidden md:block" aria-hidden>
                /
              </span>
              <h1 className="clip">{queue?.title ?? VIEW_TITLES[view]}</h1>
              <button className="primary end" onClick={() => setCreating(true)}>
                <PlusIcon className="size-4" aria-hidden /> Create ticket
              </button>
            </header>

            {/* The key starts each view at the top, not at the last one's scroll position. */}
            <div key={view} className="page">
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
                <Summary broken={loadError !== ""} onShow={showInList} />
              ) : (
                <Tickets
                  filters={activeFilters}
                  onFilters={setFilters}
                  searchRef={searchRef}
                  broken={loadError !== ""}
                  board={
                    view === "board"
                      ? { groupBy, onGroupBy: setGroupBy, onCreate: () => setCreating(true) }
                      : undefined
                  }
                />
              )}
            </div>
          </main>
        </div>

        {openTicket && (
          <TicketDialog
            key={openTicket.id}
            ticket={openTicket}
            justCreated={openTicket.id === createdId}
            onClose={() => {
              setCreatedId(undefined);
              go(view);
            }}
          />
        )}
        {creating && (
          <CreateDialog
            onCancel={() => setCreating(false)}
            onCreated={(ticket) => {
              setCreating(false);
              setCreatedId(ticket.id);
              store.add(ticket);
              open(ticket.id);
            }}
          />
        )}
        {searching && (
          <SearchDialog
            error={loadError}
            onClose={() => setSearching(false)}
            onOpen={(id) => {
              setSearching(false);
              open(id);
            }}
            onShowAll={(q) => {
              setSearching(false);
              showInList({ ...NO_FILTERS, q });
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
