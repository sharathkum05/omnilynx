import { useEffect, useState, type ReactNode } from "react";
import {
  errorText,
  PRIORITIES,
  recentActivity,
  STATUSES,
  TYPES,
  type Activity,
} from "../api";
import { useTicketCounts } from "../pages";
import { usePreloader } from "../preloader";
import { NO_FILTERS, total, UNASSIGNED, UNRESOLVED, type Filters } from "../tickets";
import { useWorkspace } from "../workspace";
import { ActivityFeed } from "./ActivityFeed";
import { PriorityLabel, STATUS_LABELS, TypeLabel } from "./labels";
import { Avatar, useAgentName } from "./ui/Avatar";

interface Props {
  /** Open the list with these filters. */
  onShow: (filters: Filters) => void;
  /** An error is already on screen, so don't also say that tickets are loading. */
  broken: boolean;
}

/** Totals for the team. Every number opens the tickets behind it. */
export function Summary({ onShow, broken }: Props) {
  const { agents, saves, reloads } = useWorkspace();
  const name = useAgentName();
  const counts = useTicketCounts(NO_FILTERS);
  usePreloader(counts === null);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    recentActivity()
      .then((result) => {
        setActivity(result);
        setError("");
      })
      .catch((failure) => setError(errorText(failure)));
  }, [saves, reloads]);

  if (counts === null) return broken ? null : <p className="empty">Loading tickets…</p>;

  const unresolved = counts.filter((row) => row.status !== "resolved");

  // Unassigned leads and is styled to stand out: those tickets have nobody working on them.
  const tiles = [
    {
      label: "Unassigned",
      count: total(unresolved, (row) => row.assignee === null),
      filters: { ...UNRESOLVED, assignee: [UNASSIGNED] },
    },
    ...STATUSES.map((status) => ({
      label: STATUS_LABELS[status],
      count: total(counts, (row) => row.status === status),
      filters: { ...NO_FILTERS, status: [status] },
    })),
  ];

  return (
    <div className="summary">
      <div className="tiles">
        {tiles.map(({ label, count, filters }) => (
          <button key={label} className="tile" onClick={() => onShow(filters)}>
            <strong>{count.toLocaleString()}</strong> {label}
          </button>
        ))}
      </div>

      <div className="summary-columns">
        <div className="summary-charts">
          <Bars
            title="Unresolved by priority"
            onShow={onShow}
            bars={PRIORITIES.map((priority) => ({
              id: priority,
              label: <PriorityLabel priority={priority} />,
              count: total(unresolved, (row) => row.priority === priority),
              filters: { ...UNRESOLVED, priority: [priority] },
            }))}
          />
          <Bars
            title="Unresolved by type"
            onShow={onShow}
            bars={TYPES.map((type) => ({
              id: type,
              label: <TypeLabel type={type} />,
              count: total(unresolved, (row) => row.type === type),
              filters: { ...UNRESOLVED, type: [type] },
            }))}
          />
          <Bars
            title="Unresolved by assignee"
            onShow={onShow}
            bars={[...agents.map((agent) => agent.id), null].map((id) => ({
              id: id ?? UNASSIGNED,
              label: (
                <span className="icon-label">
                  <Avatar agentId={id} /> <span className="clip">{name(id)}</span>
                </span>
              ),
              count: total(unresolved, (row) => row.assignee === id),
              filters: { ...UNRESOLVED, assignee: [id ?? UNASSIGNED] },
            }))}
          />
        </div>

        <section className="box-section">
          <h2>Recent activity</h2>
          {error ? (
            <p className="field-error">{error}</p>
          ) : (
            <ActivityFeed entries={activity} showTicket />
          )}
        </section>
      </div>
    </div>
  );
}

interface BarsProps {
  title: string;
  bars: { id: string; label: ReactNode; count: number; filters: Filters }[];
  onShow: (filters: Filters) => void;
}

function Bars({ title, bars, onShow }: BarsProps) {
  const max = Math.max(1, ...bars.map((bar) => bar.count));
  return (
    <section className="box-section">
      <h2>{title}</h2>
      <ul className="bars">
        {bars.map(({ id, label, count, filters }) => (
          <li key={id}>
            <button onClick={() => onShow(filters)}>
              {label}
              <span className="bar-track">
                <span className="bar" style={{ width: `${(count / max) * 100}%` }} />
              </span>
              <span className="bar-count">{count.toLocaleString()}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
