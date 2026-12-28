import { ArrowDownIcon, ArrowUpIcon } from "@heroicons/react/16/solid";
import { useRef, useState } from "react";
import { age } from "../age";
import { useTicketPage } from "../pages";
import { usePreloader } from "../preloader";
import { filterParams, ticketKey, type Filters, type Sort, type SortColumn } from "../tickets";
import { useWorkspace } from "../workspace";
import { Tags } from "./labels";
import { pageCount, Pagination } from "./Pagination";
import { AssigneePicker, PriorityPicker, StatusPicker, TypePicker } from "./pickers";

const PAGE_SIZE = 50;

const COLUMNS: { id: SortColumn | "tags"; label: string }[] = [
  { id: "type", label: "Type" },
  { id: "key", label: "Key" },
  { id: "subject", label: "Subject" },
  { id: "status", label: "Status" },
  { id: "priority", label: "Priority" },
  { id: "assignee", label: "Assignee" },
  { id: "customer", label: "Customer" },
  { id: "tags", label: "Tags" },
  { id: "received", label: "Received" },
];

interface Props {
  filters: Filters;
  /** How many tickets match, on every page. */
  total: number;
  /** Inbox order if left out. */
  defaultSort?: Sort;
}

/** Clicking a heading sorts up, then down, then goes back to the default. */
export function TicketList({ filters, total, defaultSort }: Props) {
  const { open } = useWorkspace();
  const [sort, setSort] = useState(defaultSort ?? null);
  const top = useRef<HTMLDivElement>(null);

  // A page number only makes sense for the filters and order it was chosen in.
  const view = `${filterParams(filters)} ${sort?.column} ${sort?.descending}`;
  const [chosen, setChosen] = useState({ view, page: 1 });
  const page = chosen.view === view ? Math.min(chosen.page, pageCount(total, PAGE_SIZE)) : 1;
  const { rows, loading } = useTicketPage(filters, sort, page, PAGE_SIZE);
  usePreloader(rows === null);

  function changePage(next: number) {
    setChosen({ view, page: next });
    top.current?.closest(".page")?.scrollTo(0, 0);
  }

  function clickHeading(column: SortColumn) {
    if (sort?.column !== column) setSort({ column, descending: false });
    else if (!sort.descending) setSort({ column, descending: true });
    else if (column === defaultSort?.column) setSort({ column, descending: false });
    else setSort(defaultSort ?? null);
  }

  return (
    <div ref={top} className="table-wrap">
      <table aria-busy={loading}>
        <thead>
          <tr>
            {COLUMNS.map(({ id, label }) => {
              const active = sort?.column === id;
              const Arrow = sort?.descending ? ArrowDownIcon : ArrowUpIcon;
              return (
                <th
                  key={id}
                  className={`col-${id}`}
                  aria-sort={active ? (sort.descending ? "descending" : "ascending") : undefined}
                >
                  {id === "tags" ? (
                    <span>{label}</span>
                  ) : (
                    <button onClick={() => clickHeading(id)}>
                      {label}
                      {active && <Arrow className="size-3.5" />}
                    </button>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows?.map((ticket) => (
            <tr key={ticket.id}>
              <td className="col-type">
                <TypePicker ticket={ticket} iconOnly />
              </td>
              <td className="col-key">
                <span className={ticket.status === "resolved" ? "key done" : "key"}>
                  {ticketKey(ticket.id)}
                </span>
              </td>
              <td className="col-subject">
                <button
                  id={`ticket-${ticket.id}`}
                  className="subject"
                  onClick={() => open(ticket.id)}
                >
                  {ticket.subject}
                </button>
              </td>
              <td className="col-status">
                <StatusPicker ticket={ticket} />
              </td>
              <td className="col-priority">
                <PriorityPicker ticket={ticket} />
              </td>
              <td className="col-assignee">
                <AssigneePicker ticket={ticket} />
              </td>
              <td className="col-customer">{ticket.customer_email}</td>
              <td className="col-tags">
                <Tags tags={ticket.tags} />
              </td>
              <td className="col-received">{age(ticket.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows === null && loading && <p className="muted">Loading tickets…</p>}
      <Pagination page={page} size={PAGE_SIZE} total={total} onPage={changePage} />
    </div>
  );
}
