import { useCallback, useEffect, useState } from "react";
import {
  errorText,
  listTickets,
  updateTicket,
  type Filters,
  type Status,
  type Ticket,
} from "./api";
import { AppSidebar, type View } from "./components/AppSidebar";
import { CreateForm } from "./components/CreateForm";
import { FilterBar } from "./components/FilterBar";
import { TicketBoard } from "./components/TicketBoard";
import { TicketDetail } from "./components/TicketDetail";
import { TicketList } from "./components/TicketList";

const NO_FILTERS: Filters = { status: "", priority: "", q: "" };
const SEARCH_DELAY_MS = 250;

export function App() {
  const [view, setView] = useState<View>("list");
  const [filters, setFilters] = useState(NO_FILTERS);
  const [search, setSearch] = useState("");
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [listError, setListError] = useState("");
  const [moveError, setMoveError] = useState("");
  const [refreshCount, setRefreshCount] = useState(0);
  // The whole ticket, not just its ID, so it stays open when a change
  // moves it out of the current filter.
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [creating, setCreating] = useState(false);

  const refresh = useCallback(() => setRefreshCount((count) => count + 1), []);

  // Search after a pause in typing.
  useEffect(() => {
    const timer = setTimeout(
      () => setFilters((current) => (current.q === search ? current : { ...current, q: search })),
      SEARCH_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [search]);

  // Aborting the previous request keeps a slow, older response from
  // replacing a newer one.
  useEffect(() => {
    const controller = new AbortController();
    listTickets(filters, controller.signal)
      .then((result) => {
        setTickets(result);
        setListError("");
      })
      .catch((error) => {
        if (!controller.signal.aborted) setListError(errorText(error));
      });
    return () => controller.abort();
  }, [filters, refreshCount]);

  const handleUpdated = useCallback(
    (ticket: Ticket) => {
      // The agent may have opened another ticket while this one was saving.
      setSelected((current) => (current?.id === ticket.id ? ticket : current));
      refresh();
    },
    [refresh],
  );

  function changeView(next: View) {
    setView(next);
    // The board shows every status, so a status filter would empty its columns.
    if (next === "board") setFilters((current) => ({ ...current, status: "" }));
  }

  async function moveTicket(ticket: Ticket, status: Status) {
    setMoveError("");
    try {
      handleUpdated(await updateTicket(ticket.id, { status }));
    } catch (error) {
      setMoveError(`"${ticket.subject}" wasn't moved. ${errorText(error)}`);
    }
  }

  function handleCreated(ticket: Ticket) {
    setCreating(false);
    setSelected(ticket);
    refresh();
  }

  function openTicket(ticket: Ticket) {
    setCreating(false);
    setSelected(ticket);
  }

  function closeTicket() {
    // Send keyboard users back to the row they came from.
    document.getElementById(`row-${selected?.id}`)?.focus();
    setSelected(null);
  }

  function clearFilters() {
    setFilters(NO_FILTERS);
    setSearch("");
  }

  const hasFilters = Boolean(filters.status || filters.priority || search);
  const panelOpen = creating || selected !== null;

  const selectedId = creating ? undefined : selected?.id;

  function renderTickets() {
    if (tickets === null) return listError ? null : <p className="empty">Loading tickets…</p>;
    if (tickets.length === 0) {
      return (
        <div className="empty">
          <p>
            {hasFilters
              ? "No tickets match these filters."
              : "No tickets yet. Create one with New ticket."}
          </p>
          {hasFilters && <button onClick={clearFilters}>Clear filters</button>}
        </div>
      );
    }
    return view === "board" ? (
      <TicketBoard
        tickets={tickets}
        selectedId={selectedId}
        onSelect={openTicket}
        onMove={moveTicket}
      />
    ) : (
      <TicketList tickets={tickets} selectedId={selectedId} onSelect={openTicket} />
    );
  }

  return (
    <div className="shell">
      <AppSidebar view={view} onViewChange={changeView} onCreate={() => setCreating(true)} />

      <div className={panelOpen ? "app panel-open" : "app"}>
        <main className="inbox">
          <header className="page-header">
            <h1>Support tickets</h1>
            <button className="primary" onClick={() => setCreating(true)}>
              New ticket
            </button>
          </header>
          <FilterBar
            filters={filters}
            search={search}
            count={tickets?.length}
            showStatus={view === "list"}
            onSearch={setSearch}
            onChange={(changes) => setFilters((current) => ({ ...current, ...changes }))}
          />
          {listError && (
            <div className="error" role="alert">
              {listError} <button onClick={refresh}>Try again</button>
            </div>
          )}
          {moveError && (
            <div className="error" role="alert">
              {moveError} <button onClick={() => setMoveError("")}>Dismiss</button>
            </div>
          )}
          {renderTickets()}
        </main>

        {panelOpen && (
          <aside className="panel" aria-label={creating ? "New ticket" : "Ticket details"}>
            {creating ? (
              <CreateForm onCreated={handleCreated} onCancel={() => setCreating(false)} />
            ) : (
              selected && (
                <TicketDetail
                  key={selected.id}
                  ticket={selected}
                  onUpdated={handleUpdated}
                  onClose={closeTicket}
                />
              )
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
