import { useCallback, useEffect, useState } from "react";
import { errorText, listTickets, type Filters, type Ticket } from "./api";
import { CreateForm } from "./components/CreateForm";
import { FilterBar } from "./components/FilterBar";
import { TicketDetail } from "./components/TicketDetail";
import { TicketList } from "./components/TicketList";

const NO_FILTERS: Filters = { status: "", priority: "", q: "" };
const SEARCH_DELAY_MS = 250;

export function App() {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [search, setSearch] = useState("");
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [listError, setListError] = useState("");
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

  function handleCreated(ticket: Ticket) {
    setCreating(false);
    setSelected(ticket);
    refresh();
  }

  function openTicket(ticket: Ticket) {
    setCreating(false);
    setSelected(ticket);
  }

  const hasFilters = Boolean(filters.status || filters.priority || search);

  return (
    <div className={`app ${selected || creating ? "has-detail" : ""}`}>
      <header className="topbar">
        <h1>Ticket triage</h1>
        <button className="primary" onClick={() => setCreating(true)}>
          New ticket
        </button>
      </header>

      <section className="inbox" aria-label="Inbox">
        <FilterBar
          filters={filters}
          search={search}
          onSearch={setSearch}
          onChange={(changes) => setFilters((current) => ({ ...current, ...changes }))}
        />
        {listError && (
          <div className="error" role="alert">
            {listError} <button onClick={refresh}>Try again</button>
          </div>
        )}
        <TicketList
          tickets={tickets}
          failed={Boolean(listError)}
          selectedId={creating ? undefined : selected?.id}
          onSelect={openTicket}
          onClearFilters={
            hasFilters
              ? () => {
                  setFilters(NO_FILTERS);
                  setSearch("");
                }
              : undefined
          }
        />
      </section>

      <main className="detail">
        {creating ? (
          <CreateForm onCreated={handleCreated} onCancel={() => setCreating(false)} />
        ) : selected ? (
          <TicketDetail
            key={selected.id}
            ticket={selected}
            onUpdated={handleUpdated}
            onClose={() => setSelected(null)}
          />
        ) : (
          <p className="placeholder">Select a ticket to read it and set its status and priority.</p>
        )}
      </main>
    </div>
  );
}
