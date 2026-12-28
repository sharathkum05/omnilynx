import type { RefObject } from "react";
import { useSettled, useTicketCounts } from "../pages";
import { usePreloader } from "../preloader";
import { hasFilters, total, type Filters, type Sort } from "../tickets";
import { FilterBar } from "./FilterBar";
import { TicketBoard, type GroupBy } from "./TicketBoard";
import { TicketList } from "./TicketList";

interface Props {
  filters: Filters;
  onFilters: (filters: Filters) => void;
  searchRef: RefObject<HTMLInputElement | null>;
  /** An error is already on screen, so don't also say that tickets are loading. */
  broken: boolean;
  /** Left out for the list. */
  board?: { groupBy: GroupBy; onGroupBy: (groupBy: GroupBy) => void; onCreate: () => void };
  /** The list's order until a heading is clicked. Inbox order if left out. */
  defaultSort?: Sort;
}

/** The filters, and the tickets that match them on the board or in the list. */
export function Tickets({ filters, onFilters, searchRef, broken, board, defaultSort }: Props) {
  // Wait for a pause in typing before asking the server.
  const settled: Filters = { ...filters, q: useSettled(filters.q) };
  const counts = useTicketCounts(settled);
  const count = counts && total(counts);
  usePreloader(counts === null);

  function renderTickets() {
    if (counts === null) return broken ? null : <p className="empty">Loading tickets…</p>;
    if (count === 0) {
      return (
        <p className="empty">
          {hasFilters(settled)
            ? "No tickets match these filters."
            : "No tickets yet. Choose Create ticket to add one."}
        </p>
      );
    }
    if (board) {
      return (
        <TicketBoard
          filters={settled}
          counts={counts}
          groupBy={board.groupBy}
          onCreate={board.onCreate}
        />
      );
    }
    return <TicketList filters={settled} total={count ?? 0} defaultSort={defaultSort} />;
  }

  return (
    <>
      <FilterBar
        filters={filters}
        count={count}
        searchRef={searchRef}
        onChange={onFilters}
        board={board}
      />
      {renderTickets()}
    </>
  );
}
