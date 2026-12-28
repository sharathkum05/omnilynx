import { ArrowLeftIcon } from "@heroicons/react/16/solid";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errorText, listAgents, type Agent } from "../api";
import { hidePreloader } from "../preloader";
import { go, useRoute } from "../route";
import { useOpenTicket, useTicketStore } from "../store";
import { NO_FILTERS, type Sort } from "../tickets";
import { WorkspaceContext } from "../workspace";
import { TicketDialog } from "./TicketDialog";
import { Tickets } from "./Tickets";
import { Notice } from "./ui/Notice";

const NEWEST_FIRST: Sort = { column: "received", descending: true };

/** The ticket list with 100,000 tickets. Opened at /100k. Nothing in the app links here. */
export function LargePage() {
  const { ticketId } = useRoute();
  const [agents, setAgents] = useState<Agent[]>([]);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [reloads, setReloads] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const store = useTicketStore("", setNotice);
  const openTicket = useOpenTicket(ticketId, store, reloads, setNotice);

  const onLoadError = useCallback((error: unknown) => setLoadError(errorText(error)), []);
  const open = useCallback((id: string) => go("list", id), []);
  const workspace = useMemo(
    () => ({
      ...store,
      agents,
      me: "",
      readOnly: true,
      reloads,
      open,
      onLoadError,
      notify: setNotice,
    }),
    [store, agents, reloads, open, onLoadError],
  );

  useEffect(() => {
    document.title = "100,000 tickets - Ticket triage";
  }, []);
  useEffect(() => {
    listAgents().then(setAgents, onLoadError);
  }, [reloads, onLoadError]);
  useEffect(() => {
    if (loadError) hidePreloader();
  }, [loadError]);

  return (
    <WorkspaceContext value={workspace}>
      <main className="flex h-dvh flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-card px-6">
          <h1>100,000 tickets</h1>
          <span className="muted">View only</span>
          <a className="back end" href="/">
            <ArrowLeftIcon className="size-4" aria-hidden /> Back to tickets
          </a>
        </header>
        <div className="page">
          {loadError && (
            <div className="error" role="alert">
              {loadError}{" "}
              <button
                className="link"
                onClick={() => {
                  setLoadError("");
                  setReloads((count) => count + 1);
                }}
              >
                Try again
              </button>
            </div>
          )}
          <LastLoad />
          <Tickets
            filters={filters}
            onFilters={setFilters}
            searchRef={searchRef}
            broken={loadError !== ""}
            defaultSort={NEWEST_FIRST}
          />
        </div>
      </main>
      {openTicket && (
        <TicketDialog
          key={openTicket.id}
          ticket={openTicket}
          justCreated={false}
          onClose={() => go("list")}
        />
      )}
      <Notice message={notice} onClose={() => setNotice("")} />
    </WorkspaceContext>
  );
}

/** The size and time of the last page of tickets, as the browser measured them. */
function LastLoad() {
  const [last, setLast] = useState<PerformanceResourceTiming>();

  useEffect(() => {
    const observer = new PerformanceObserver((list) => {
      const pages = (list.getEntries() as PerformanceResourceTiming[]).filter(
        // A request that was cancelled for a newer one has no size.
        ({ name, decodedBodySize }) =>
          new URL(name).pathname === "/api/100k/tickets" && decodedBodySize > 0,
      );
      if (pages.length > 0) setLast(pages[pages.length - 1]);
    });
    observer.observe({ type: "resource", buffered: true });
    return () => observer.disconnect();
  }, []);

  return (
    <p className="last-load">
      Only 50 tickets load at a time.
      {last &&
        ` This page is ${Math.round(last.decodedBodySize / 1000)} KB and took ${duration(last.duration)}.`}
    </p>
  );
}

const duration = (ms: number) =>
  ms < 1000 ? `${Math.max(1, Math.round(ms))} ms` : `${(ms / 1000).toFixed(1)} s`;
