/** One picker per ticket field. Used in the list, the ticket window and the filters. */
import { ChevronDownIcon } from "@heroicons/react/16/solid";
import { PRIORITIES, STATUSES, TYPES, type Agent, type Ticket } from "../api";
import { UNASSIGNED } from "../tickets";
import { useWorkspace } from "../workspace";
import {
  PRIORITY_LABELS,
  PriorityLabel,
  STATUS_LABELS,
  StatusLozenge,
  TYPE_LABELS,
  TypeLabel,
} from "./labels";
import { Avatar, useAgentName } from "./ui/Avatar";
import { Picker, type Option } from "./ui/menus";

export const STATUS_OPTIONS = STATUSES.map((value) => ({
  value,
  text: STATUS_LABELS[value],
  label: <StatusLozenge status={value} />,
}));

export const PRIORITY_OPTIONS = PRIORITIES.map((value) => ({
  value,
  text: PRIORITY_LABELS[value],
  label: <PriorityLabel priority={value} />,
}));

export const TYPE_OPTIONS = TYPES.map((value) => ({
  value,
  text: TYPE_LABELS[value],
  label: <TypeLabel type={value} />,
}));

export const agentOptions = (agents: Agent[]): Option<string>[] =>
  agents.map(({ id, name }) => ({
    value: id,
    text: name,
    label: (
      <span className="icon-label">
        <Avatar agentId={id} /> {name}
      </span>
    ),
  }));

export function StatusPicker({ ticket }: { ticket: Ticket }) {
  const { update } = useWorkspace();
  return (
    <Picker
      name="Status"
      className={`lozenge ${ticket.status} status-picker`}
      value={ticket.status}
      options={STATUS_OPTIONS}
      onChange={(status) => update(ticket, { status })}
    >
      {STATUS_LABELS[ticket.status]} <ChevronDownIcon className="size-3.5" />
    </Picker>
  );
}

export function PriorityPicker({ ticket }: { ticket: Ticket }) {
  const { update } = useWorkspace();
  return (
    <Picker
      name="Priority"
      value={ticket.priority}
      options={PRIORITY_OPTIONS}
      onChange={(priority) => update(ticket, { priority })}
    >
      <PriorityLabel priority={ticket.priority} />
    </Picker>
  );
}

export function TypePicker({ ticket, iconOnly }: { ticket: Ticket; iconOnly?: boolean }) {
  const { update } = useWorkspace();
  return (
    <Picker
      name="Type"
      value={ticket.type}
      options={TYPE_OPTIONS}
      onChange={(type) => update(ticket, { type })}
    >
      <TypeLabel type={ticket.type} iconOnly={iconOnly} />
    </Picker>
  );
}

export function AssigneePicker({ ticket }: { ticket: Ticket }) {
  const { agents, update } = useWorkspace();
  const name = useAgentName();
  const nobody = {
    value: UNASSIGNED,
    text: "Unassigned",
    label: (
      <span className="icon-label">
        <Avatar agentId={null} /> Unassigned
      </span>
    ),
  };
  return (
    <Picker
      name="Assignee"
      value={ticket.assignee ?? UNASSIGNED}
      options={[nobody, ...agentOptions(agents)]}
      onChange={(id) => update(ticket, { assignee: id === UNASSIGNED ? null : id })}
    >
      <span className={ticket.assignee ? "icon-label" : "icon-label muted"}>
        <Avatar agentId={ticket.assignee} /> <span className="clip">{name(ticket.assignee)}</span>
      </span>
    </Picker>
  );
}
