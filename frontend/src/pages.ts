import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errorText, listTickets, ticketCounts, type Ticket, type TicketCount } from "./api";
import {
  filterParams,
  inboxOrder,
  matchesFilters,
  matchesSearch,
  type Filters,
  type Sort,
} from "./tickets";
import { useWorkspace } from "./workspace";

interface TicketPage {
  /** Null until the first page arrives. */
  rows: Ticket[] | null;
  loading: boolean;
}

/** One numbered page of tickets. It reloads after a save, so every row is in its place. */
export function useTicketPage(
  filters: Filters,
  sort: Sort | null,
  page: number,
  size: number,
): TicketPage {
  const { tickets, saves, reloads, revision, receive, onLoadError } = useWorkspace();
  const [ids, setIds] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(false);

  const query = filterParams(filters);
  query.set("limit", String(size));
  query.set("page", String(page));
  if (sort) {
    query.set("sort", sort.column);
    query.set("descending", String(sort.descending));
  }
  const params = query.toString();

  useEffect(() => {
    const controller = new AbortController();
    const since = revision();
    setLoading(true);
    listTickets(params, controller.signal)
      .then((found) => {
        if (controller.signal.aborted) return;
        receive(found.tickets, since);
        setIds(found.tickets.map((ticket) => ticket.id));
        setLoading(false);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        onLoadError(error);
        setLoading(false);
      });
    return () => controller.abort();
  }, [params, saves, reloads, revision, receive, onLoadError]);

  const rows = useMemo(
    () => ids && ids.map((id) => tickets.get(id)).filter((ticket) => ticket !== undefined),
    [ids, tickets],
  );
  return { rows, loading };
}

export interface TicketPages {
  /** Null until the first page arrives. */
  rows: Ticket[] | null;
  loading: boolean;
  hasMore: boolean;
  more: () => void;
}

interface Loaded {
  params: string;
  filters: Filters;
  ids: string[];
  next: string | null;
}

/** Tickets in inbox order, adding a page at a time. Null filters match nothing. */
export function useTicketPages(filters: Filters | null, size: number): TicketPages {
  const { tickets, changed, revision, receive, reloads, onLoadError, notify } = useWorkspace();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(false);
  const request = useRef<AbortController>(null);

  let params: string | null = null;
  if (filters) {
    const query = filterParams(filters);
    query.set("limit", String(size));
    params = query.toString();
  }

  const load = useCallback(
    async (cursor: string | null) => {
      if (!filters || params === null) return;
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      setLoading(true);
      const since = revision();
      try {
        const query = cursor ? `${params}&cursor=${encodeURIComponent(cursor)}` : params;
        const page = await listTickets(query, controller.signal);
        if (controller.signal.aborted) return;
        const ids = page.tickets.map((ticket) => ticket.id);
        receive(page.tickets, since);
        setLoaded((current) => ({
          params,
          filters,
          ids: cursor && current ? [...current.ids, ...ids] : ids,
          next: page.next_cursor,
        }));
      } catch (error) {
        if (controller.signal.aborted) return;
        if (cursor) notify(`Couldn't load more tickets. ${errorText(error)}`);
        else onLoadError(error);
      }
      setLoading(false);
    },
    // `params` covers the filters, which are a new object each time.
    [params, revision, receive, onLoadError, notify],
  );

  useEffect(() => {
    load(null);
    return () => request.current?.abort();
  }, [load, reloads]);

  // A cursor only works with the filters it came from.
  const next = loaded?.params === params ? loaded?.next : null;
  const more = useCallback(() => {
    if (next && !loading) load(next);
  }, [next, loading, load]);

  const empty = filters === null;
  const rows = useMemo(() => {
    if (empty) return [];
    if (!loaded) return null;
    // Until the next answer arrives, keep showing what the last one was for.
    const { filters } = loaded;
    const ids = new Set([...loaded.ids, ...changed]);
    return [...ids]
      .map((id) => tickets.get(id))
      .filter(
        (ticket): ticket is Ticket =>
          ticket !== undefined &&
          matchesFilters(ticket, filters) &&
          // The server has already searched the others.
          (!changed.has(ticket.id) || matchesSearch(ticket, filters.q)),
      )
      .sort(inboxOrder);
  }, [empty, loaded, tickets, changed]);

  return { rows, loading, hasMore: Boolean(next), more };
}

/** Totals for every ticket that matches, not only the loaded ones. */
export function useTicketCounts(filters: Filters): TicketCount[] | null {
  const { saves, reloads, onLoadError } = useWorkspace();
  const [counts, setCounts] = useState<TicketCount[] | null>(null);
  const params = filterParams(filters).toString();

  useEffect(() => {
    const controller = new AbortController();
    ticketCounts(params, controller.signal)
      .then((result) => !controller.signal.aborted && setCounts(result))
      .catch((error) => !controller.signal.aborted && onLoadError(error));
    return () => controller.abort();
  }, [params, saves, reloads, onLoadError]);

  return counts;
}

/** The value once it has stopped changing. Clearing it takes effect at once. */
export function useSettled(value: string, delay = 250): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return value === "" ? "" : settled;
}
