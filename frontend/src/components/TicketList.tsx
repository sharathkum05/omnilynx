import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";
import { STATUSES, type Ticket } from "../api";
import { age } from "../age";
import { priorityRank, ticketKey } from "../tickets";
import { useWorkspace } from "../workspace";
import { Tags } from "./labels";
import { AssigneePicker, PriorityPicker, StatusPicker, TypePicker } from "./pickers";
import { useAgentName } from "./ui/Avatar";

type Column =
  | "type"
  | "key"
  | "subject"
  | "status"
  | "priority"
  | "assignee"
  | "customer"
  | "tags"
  | "received";

const COLUMNS: { id: Column; label: string }[] = [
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

/** Tickets arrive in inbox order. Clicking a heading sorts up, then down, then resets. */
export function TicketList({ tickets }: { tickets: Ticket[] }) {
  const { open } = useWorkspace();
  const name = useAgentName();
  const [sort, setSort] = useState<{ column: Column; descending: boolean } | null>(null);

  function sortValue(ticket: Ticket, column: Column): string | number {
    switch (column) {
      case "type":
        return ticket.type;
      case "key":
        return Number(ticket.id.slice(2));
      case "subject":
        return ticket.subject.toLowerCase();
      case "status":
        return STATUSES.indexOf(ticket.status);
      case "priority":
        return priorityRank(ticket.priority);
      case "assignee":
        return ticket.assignee ? name(ticket.assignee) : "\uffff"; // unassigned last
      case "customer":
        return ticket.customer_email;
      case "tags":
        return ticket.tags.join() || "\uffff";
      case "received":
        return ticket.created_at;
    }
  }

  const rows = [...tickets];
  if (sort) {
    rows.sort((a, b) => {
      const [x, y] = [sortValue(a, sort.column), sortValue(b, sort.column)];
      return (x < y ? -1 : x > y ? 1 : 0) * (sort.descending ? -1 : 1);
    });
  }

  function clickHeading(column: Column) {
    if (sort?.column !== column) setSort({ column, descending: false });
    else setSort(sort.descending ? null : { column, descending: true });
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {COLUMNS.map(({ id, label }) => {
              const active = sort?.column === id;
              const Arrow = sort?.descending ? ArrowDown : ArrowUp;
              return (
                <th
                  key={id}
                  className={`col-${id}`}
                  aria-sort={active ? (sort.descending ? "descending" : "ascending") : undefined}
                >
                  <button onClick={() => clickHeading(id)}>
                    {label}
                    {active && <Arrow size={14} aria-hidden />}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((ticket) => (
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
    </div>
  );
}
