import { PRIORITIES, STATUSES, type Filters } from "../api";
import { PRIORITY_LABELS, STATUS_LABELS } from "./labels";

interface Props {
  filters: Filters;
  search: string;
  count?: number;
  /** The board already has a column per status, so it hides these tabs. */
  showStatus: boolean;
  onSearch: (value: string) => void;
  onChange: (changes: Partial<Filters>) => void;
}

const STATUS_TABS = [
  { value: "" as const, label: "All" },
  ...STATUSES.map((status) => ({ value: status, label: STATUS_LABELS[status] })),
];

export function FilterBar({ filters, search, count, showStatus, onSearch, onChange }: Props) {
  return (
    <>
      {showStatus && (
        <div className="status-tabs" role="group" aria-label="Filter by status">
          {STATUS_TABS.map(({ value, label }) => (
            <button
              key={label}
              aria-pressed={filters.status === value}
              onClick={() => onChange({ status: value })}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="toolbar">
        <input
          type="search"
          aria-label="Search tickets"
          placeholder="Search subject and message"
          value={search}
          onChange={(event) => onSearch(event.target.value)}
        />
        <select
          aria-label="Filter by priority"
          value={filters.priority}
          onChange={(event) => onChange({ priority: event.target.value as Filters["priority"] })}
        >
          <option value="">Any priority</option>
          {PRIORITIES.map((priority) => (
            <option key={priority} value={priority}>
              {PRIORITY_LABELS[priority]}
            </option>
          ))}
        </select>
        <span className="count" role="status">
          {count !== undefined && `${count} ${count === 1 ? "ticket" : "tickets"}`}
        </span>
      </div>
    </>
  );
}
