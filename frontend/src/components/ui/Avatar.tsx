import { UserIcon } from "@heroicons/react/16/solid";
import { useWorkspace } from "../../workspace";

// Dark enough for white initials.
const COLORS = ["#6e5dc6", "#1f6a83", "#ae2e24", "#216e4e", "#974f0c", "#943d73"];

/** Decorative: always put the name beside it, or on the element around it. */
export function Avatar({ agentId, size = 24 }: { agentId: string | null; size?: number }) {
  const { agents } = useWorkspace();
  const index = agents.findIndex((agent) => agent.id === agentId);
  const style = { width: size, height: size, fontSize: size * 0.4 };
  if (index < 0) {
    return (
      <span className="avatar nobody" style={style} aria-hidden>
        <UserIcon width={size * 0.62} />
      </span>
    );
  }
  const initials = agents[index].name.split(" ").map((word) => word[0]);
  return (
    <span
      className="avatar"
      style={{ ...style, background: COLORS[index % COLORS.length] }}
      aria-hidden
    >
      {initials.slice(0, 2).join("")}
    </span>
  );
}

export function useAgentName() {
  const { agents } = useWorkspace();
  return (id: string | null) => agents.find((agent) => agent.id === id)?.name ?? "Unassigned";
}
