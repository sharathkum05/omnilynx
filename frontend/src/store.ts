import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  errorText,
  getTicket,
  updateTicket,
  type Ticket,
  type TicketChanges,
} from "./api";
import { ticketKey } from "./tickets";

export interface TicketStore {
  /** The latest version of every ticket loaded so far. Lists hold only IDs. */
  tickets: ReadonlyMap<string, Ticket>;
  /** Tickets created or edited here, which may now belong in a different list. */
  changed: ReadonlySet<string>;
  /** Goes up after every save, so totals and activity know when to reload. */
  saves: number;
  /** Call before asking the server for tickets, and pass the result to `receive`. */
  revision: () => number;
  receive: (rows: Ticket[], since: number) => void;
  add: (ticket: Ticket) => void;
  update: (ticket: Ticket, changes: TicketChanges) => Promise<boolean>;
}

export function useTicketStore(me: string, notify: (message: string) => void): TicketStore {
  const [{ tickets, changed }, setState] = useState<Pick<TicketStore, "tickets" | "changed">>({
    tickets: new Map(),
    changed: new Set(),
  });
  const [saves, setSaves] = useState(0);
  const edits = useRef(0);
  const pending = useRef(new Map<string, number>());
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const revision = useCallback(() => edits.current, []);

  const receive = useCallback((rows: Ticket[], since: number) => {
    // The server may have answered before it saw a change made here.
    const outdated = since !== edits.current;
    const waiting = new Set(pending.current.keys());
    setState((current) => {
      const next = new Map(current.tickets);
      for (const row of rows) {
        const keep = current.changed.has(row.id) && (outdated || waiting.has(row.id));
        if (!keep) next.set(row.id, row);
      }
      return { ...current, tickets: next };
    });
  }, []);

  const replace = useCallback((id: string, change: (current?: Ticket) => Ticket) => {
    edits.current += 1;
    setState((current) => ({
      tickets: new Map(current.tickets).set(id, change(current.tickets.get(id))),
      changed: new Set(current.changed).add(id),
    }));
  }, []);

  const add = useCallback(
    (ticket: Ticket) => {
      replace(ticket.id, () => ticket);
      setSaves((count) => count + 1);
    },
    [replace],
  );

  // The change shows at once and is saved behind it. Saves go out one at a
  // time, so two quick changes to a ticket can't arrive in the wrong order.
  const update = useCallback(
    (ticket: Ticket, changes: TicketChanges): Promise<boolean> => {
      const { id } = ticket;
      const finished = () => {
        const left = (pending.current.get(id) ?? 1) - 1;
        if (left) pending.current.set(id, left);
        else pending.current.delete(id);
        return left === 0;
      };

      replace(id, (current = ticket) => {
        const next = { ...current, ...changes };
        // The server does the same. This is so the label doesn't wait for it.
        if (next.priority !== current.priority) next.priority_source = null;
        return next;
      });
      pending.current.set(id, (pending.current.get(id) ?? 0) + 1);
      const save = queue.current.then(async () => {
        try {
          const saved = await updateTicket(id, changes, me);
          // A newer change is already on screen, so keep that one.
          if (finished()) replace(id, () => saved);
          setSaves((count) => count + 1);
          return true;
        } catch (error) {
          finished();
          notify(`${ticketKey(id)} wasn't changed. ${errorText(error)}`);
          const actual = await getTicket(id).catch(() => null);
          if (actual) replace(id, () => actual);
          return false;
        }
      });
      queue.current = save;
      return save;
    },
    [me, notify, replace],
  );

  return useMemo(
    () => ({ tickets, changed, saves, revision, receive, add, update }),
    [tickets, changed, saves, revision, receive, add, update],
  );
}

/** The ticket in the address. A shared link can point to one that no list has loaded. */
export function useOpenTicket(
  id: string | undefined,
  { tickets, revision, receive }: TicketStore,
  reloads: number,
  notify: (message: string) => void,
): Ticket | undefined {
  const ticket = id ? tickets.get(id) : undefined;
  const missing = ticket ? undefined : id;
  useEffect(() => {
    if (!missing) return;
    let current = true;
    const since = revision();
    getTicket(missing).then(
      (found) => receive([found], since),
      (error) => current && notify(errorText(error)),
    );
    return () => {
      current = false;
    };
  }, [missing, reloads, revision, receive, notify]);
  return ticket;
}
