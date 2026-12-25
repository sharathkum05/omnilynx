import { useEffect, useState, type ReactNode } from "react";
import {
  errorText,
  PRIORITIES,
  recentActivity,
  STATUSES,
  TYPES,
  type Activity,
  type Ticket,
} from "../api";
import { NO_FILTERS, UNASSIGNED, type Filters } from "../tickets";
import { useWorkspace } from "../workspace";
import { ActivityFeed } from "./ActivityFeed";
import { PriorityLabel, STATUS_LABELS, TypeLabel } from "./labels";
import { Avatar, useAgentName } from "./ui/Avatar";

interface Props {
  tickets: Ticket[];
  /** Open the list with these filters. */
  onShow: (filters: Filters) => void;
}

/** Totals for the team. Every number opens the tickets behind it. */
export function Summary({ tickets, onShow }: Props) {
  const { agents, saves } = useWorkspace();
  const name = useAgentName();
  const [activity, setActivity] = useState<Activity[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    recentActivity()
      .then((result) => {
        setActivity(result);
        setError("");
      })
      .catch((failure) => setError(errorText(failure)));
  }, [saves]);

  const unresolved = tickets.filter((ticket) => ticket.status !== "resolved");
  const UNRESOLVED: Filters = { ...NO_FILTERS, status: ["open", "in_progress"] };

  const tiles = [
    ...STATUSES.map((status) => ({
      label: STATUS_LABELS[status],
      count: tickets.filter((ticket) => ticket.status === status).length,
      filters: { ...NO_FILTERS, status: [status] },
    })),
    {
      label: "Unassigned",
      count: unresolved.filter((ticket) => ticket.assignee === null).length,
      filters: { ...UNRESOLVED, assignee: [UNASSIGNED] },
    },
  ];

  return (
    <div className="summary">
      <div className="tiles">
        {tiles.map(({ label, count, filters }) => (
          <button key={label} className="tile" onClick={() => onShow(filters)}>
            <strong>{count}</strong> {label}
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
              count: unresolved.filter((ticket) => ticket.priority === priority).length,
              filters: { ...UNRESOLVED, priority: [priority] },
            }))}
          />
          <Bars
            title="Unresolved by type"
            onShow={onShow}
            bars={TYPES.map((type) => ({
              id: type,
              label: <TypeLabel type={type} />,
              count: unresolved.filter((ticket) => ticket.type === type).length,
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
              count: unresolved.filter((ticket) => ticket.assignee === id).length,
              filters: { ...UNRESOLVED, assignee: [id ?? UNASSIGNED] },
            }))}
          />
        </div>

        <section className="box-section">
          <h2>Recent activity</h2>
          {error ? (
            <p className="field-error">{error}</p>
          ) : (
            <ActivityFeed
              entries={activity}
              subjects={new Map(tickets.map((ticket) => [ticket.id, ticket.subject]))}
            />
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
              <span className="bar-count">{count}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
