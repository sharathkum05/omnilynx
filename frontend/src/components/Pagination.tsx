import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/16/solid";

interface Props {
  page: number;
  size: number;
  /** Every matching ticket, not only this page's. */
  total: number;
  onPage: (page: number) => void;
}

export function Pagination({ page, size, total, onPage }: Props) {
  const pages = pageCount(total, size);
  const last = Math.min(page * size, total);

  function step(to: number) {
    if (to >= 1 && to <= pages) onPage(to);
  }

  function jump(form: FormData) {
    const wanted = parseInt(String(form.get("page")).replace(/\D/g, ""), 10);
    if (wanted) onPage(Math.min(wanted, pages));
  }

  return (
    <nav className="pagination" aria-label="Pages">
      <span className="muted" role="status">
        {((page - 1) * size + 1).toLocaleString()}–{last.toLocaleString()} of{" "}
        {total.toLocaleString()}
      </span>

      {/* Not `disabled`, which would drop keyboard focus on the first and last page. */}
      <button className="end" aria-disabled={page === 1} onClick={() => step(page - 1)}>
        <ChevronLeftIcon className="size-4" /> Previous
      </button>
      <span className="page-now">
        Page {page.toLocaleString()} of {pages.toLocaleString()}
      </span>
      <ol>
        {pageNumbers(page, pages).map((number, index) => (
          <li key={number ?? `gap-${index}`}>
            {number === null ? (
              <span className="muted">…</span>
            ) : (
              <button
                aria-label={`Page ${number}`}
                aria-current={number === page ? "page" : undefined}
                onClick={() => onPage(number)}
              >
                {number.toLocaleString()}
              </button>
            )}
          </li>
        ))}
      </ol>
      <button aria-disabled={page === pages} onClick={() => step(page + 1)}>
        Next <ChevronRightIcon className="size-4" />
      </button>

      {pages > MAX_NUMBERS && (
        <form action={jump}>
          <label>
            Go to page <input name="page" inputMode="numeric" autoComplete="off" />
          </label>
        </form>
      )}
    </nav>
  );
}

export const pageCount = (total: number, size: number) => Math.max(1, Math.ceil(total / size));

const MAX_NUMBERS = 7;

/** Always the same length, so Next stays put while paging. Null is a gap. */
function pageNumbers(page: number, pages: number): (number | null)[] {
  if (pages <= MAX_NUMBERS) return range(1, pages);
  if (page <= 4) return [...range(1, 5), null, pages];
  if (page >= pages - 3) return [1, null, ...range(pages - 4, pages)];
  return [1, null, page - 1, page, page + 1, null, pages];
}

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index);
