import { PRIORITIES, STATUSES, type Filters } from "../api";
import { PRIORITY_LABELS, STATUS_LABELS } from "./labels";

interface Props {
  filters: Filters;
  search: string;
  onSearch: (value: string) => void;
  onChange: (changes: Partial<Filters>) => void;
}

export function FilterBar({ filters, search, onSearch, onChange }: Props) {
  return (
    <div className="filters">
      <input
        type="search"
        aria-label="Search tickets"
        placeholder="Search subject and message"
        value={search}
        onChange={(event) => onSearch(event.target.value)}
      />
      <select
        aria-label="Filter by status"
        value={filters.status}
        onChange={(event) => onChange({ status: event.target.value as Filters["status"] })}
      >
        <option value="">Any status</option>
        {STATUSES.map((status) => (
          <option key={status} value={status}>
            {STATUS_LABELS[status]}
          </option>
        ))}
      </select>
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
    </div>
  );
}
