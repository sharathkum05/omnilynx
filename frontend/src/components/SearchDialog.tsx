import { MagnifyingGlassIcon, XMarkIcon } from "@heroicons/react/20/solid";
import { Dialog } from "radix-ui";
import { useState, type KeyboardEvent } from "react";
import { useReturnFocus } from "../focus";
import { cn } from "../lib/utils";
import { useSettled, useTicketPages } from "../pages";
import { NO_FILTERS, ticketKey } from "../tickets";
import { StatusLozenge, TypeLabel } from "./labels";

const LIMIT = 8;

interface Props {
  /** The last request failed. */
  error: string;
  onOpen: (ticketId: string) => void;
  /** Show every match in the list. */
  onShowAll: (q: string) => void;
  onClose: () => void;
}

/** Finds a ticket from any page. Arrow keys choose, Enter opens. */
export function SearchDialog({ error, onOpen, onShowAll, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const returnFocus = useReturnFocus();
  const settled = useSettled(query).trim();
  const pages = useTicketPages(settled ? { ...NO_FILTERS, q: settled } : null, LIMIT);

  const q = query.trim();
  const waiting = q !== "" && (q !== settled || pages.loading);
  const found = q ? (pages.rows ?? []).slice(0, LIMIT) : [];
  const options = [
    ...found.map((ticket) => ({ id: ticket.id, run: () => onOpen(ticket.id) })),
    ...(found.length && pages.hasMore ? [{ id: "all", run: () => onShowAll(q) }] : []),
  ];
  const active = Math.min(index, options.length - 1);

  function onKeyDown(event: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && options.length) {
      event.preventDefault();
      setIndex((active + step + options.length) % options.length);
    } else if (event.key === "Enter" && !waiting) {
      options[active]?.run();
    }
  }

  const option = (position: number) => ({
    id: `search-${options[position].id}`,
    role: "option",
    "aria-selected": position === active,
    className: cn(
      "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 active:bg-foreground/10",
      position === active && "bg-foreground/7",
    ),
    onPointerMove: () => setIndex(position),
    onClick: options[position].run,
  });

  function message() {
    if (error) return error;
    if (!q) return "Search by subject, message, customer, tag or key, such as SUP-15.";
    if (waiting && !found.length) return "Searching…";
    if (!found.length) return `No tickets match “${q}”. Check the spelling or try fewer words.`;
    return "";
  }

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay search-overlay">
          <Dialog.Content
            className="dialog max-w-xl"
            aria-describedby={undefined}
            onCloseAutoFocus={returnFocus}
          >
            <Dialog.Title className="sr-only">Search tickets</Dialog.Title>
            <div className="flex items-center gap-3 border-b border-border py-2 pr-2 pl-4">
              <MagnifyingGlassIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              <input
                autoFocus
                role="combobox"
                aria-label="Search tickets"
                aria-expanded={options.length > 0}
                aria-controls="search-results"
                aria-activedescendant={options.length ? `search-${options[active].id}` : undefined}
                autoComplete="off"
                className="search-input"
                placeholder="Search tickets"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setIndex(0);
                }}
                onKeyDown={onKeyDown}
              />
              <Dialog.Close className="quiet icon-button" aria-label="Close search">
                <XMarkIcon className="size-5" aria-hidden />
              </Dialog.Close>
            </div>

            <p
              role="status"
              className={message() ? "px-4 py-6 text-muted-foreground" : "sr-only"}
            >
              {message() || `${found.length} shown`}
            </p>
            <ul
              id="search-results"
              role="listbox"
              aria-label="Tickets"
              aria-busy={waiting}
              className={options.length && !error ? "p-2" : "hidden"}
            >
              {found.map((ticket, position) => (
                <li key={ticket.id} {...option(position)}>
                  <TypeLabel type={ticket.type} iconOnly />
                  <span className="min-w-0 flex-1">
                    <span className="clip block font-medium">{ticket.subject}</span>
                    <span className="clip block text-xs text-muted-foreground">
                      {ticketKey(ticket.id)} · {ticket.customer_email}
                    </span>
                  </span>
                  <StatusLozenge status={ticket.status} />
                </li>
              ))}
              {options.length > found.length && (
                <li {...option(found.length)}>Show all matches in the list</li>
              )}
            </ul>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
