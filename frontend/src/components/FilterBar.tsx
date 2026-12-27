import { MagnifyingGlassIcon } from "@heroicons/react/16/solid";
import type { RefObject } from "react";
import { hasFilters, NO_FILTERS, ticketTotal, UNASSIGNED, type Filters } from "../tickets";
import { useWorkspace } from "../workspace";
import { PRIORITY_OPTIONS, STATUS_OPTIONS, TYPE_OPTIONS } from "./pickers";
import type { GroupBy } from "./TicketBoard";
import { Avatar, useAgentName } from "./ui/Avatar";
import { FilterMenu, Picker } from "./ui/menus";

const GROUPS: { value: GroupBy; text: string; label: string }[] = [
  { value: "none", text: "None", label: "None" },
  { value: "assignee", text: "Assignee", label: "Assignee" },
  { value: "priority", text: "Priority", label: "Priority" },
  { value: "type", text: "Type", label: "Type" },
];

interface Props {
  filters: Filters;
  /** Every matching ticket, or null while loading. */
  count: number | null;
  searchRef: RefObject<HTMLInputElement | null>;
  onChange: (filters: Filters) => void;
  /** Only the board can be grouped. It also has a column per status, so no status filter. */
  board?: { groupBy: GroupBy; onGroupBy: (groupBy: GroupBy) => void };
}

export function FilterBar({ filters, count, searchRef, onChange, board }: Props) {
  const { agents } = useWorkspace();
  const name = useAgentName();
  const set = (changes: Partial<Filters>) => onChange({ ...filters, ...changes });
  const groupBy = GROUPS.find((group) => group.value === board?.groupBy);

  return (
    <div className="toolbar">
      <label className="search">
        <MagnifyingGlassIcon className="size-4" />
        <input
          ref={searchRef}
          type="search"
          aria-label="Search tickets"
          placeholder="Search tickets"
          value={filters.q}
          onChange={(event) => set({ q: event.target.value })}
        />
      </label>

      <div className="avatar-filter" role="group" aria-label="Filter by assignee">
        {[...agents.map((agent) => agent.id), UNASSIGNED].map((id) => {
          const active = filters.assignee.includes(id);
          return (
            <button
              key={id}
              title={name(id)}
              aria-label={name(id)}
              aria-pressed={active}
              onClick={() =>
                set({
                  assignee: active
                    ? filters.assignee.filter((other) => other !== id)
                    : [...filters.assignee, id],
                })
              }
            >
              <Avatar agentId={id} size={30} />
            </button>
          );
        })}
      </div>

      {!board && (
        <FilterMenu
          name="Status"
          values={filters.status}
          options={STATUS_OPTIONS}
          onChange={(status) => set({ status })}
        />
      )}
      <FilterMenu
        name="Priority"
        values={filters.priority}
        options={PRIORITY_OPTIONS}
        onChange={(priority) => set({ priority })}
      />
      <FilterMenu
        name="Type"
        values={filters.type}
        options={TYPE_OPTIONS}
        onChange={(type) => set({ type })}
      />
      {hasFilters(filters) && (
        <button className="quiet" onClick={() => onChange(NO_FILTERS)}>
          Clear filters
        </button>
      )}

      <span className="count" role="status">
        {count !== null && ticketTotal(count)}
      </span>
      {board && groupBy && (
        <Picker
          name="Group by"
          className="filter"
          value={groupBy.value}
          options={GROUPS}
          onChange={board.onGroupBy}
        >
          Group by: {groupBy.text}
        </Picker>
      )}
    </div>
  );
}
