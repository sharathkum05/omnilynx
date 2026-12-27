import type { TicketPages } from "../pages";

export function ShowMore({ pages }: { pages: TicketPages }) {
  const { loading, hasMore, more } = pages;
  if (!hasMore) return null;
  return (
    // Not `disabled`, which would drop keyboard focus while the page loads.
    <button className="show-more" aria-disabled={loading} onClick={more}>
      {loading ? "Loading…" : "Show more"}
    </button>
  );
}
