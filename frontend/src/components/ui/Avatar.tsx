import { UserIcon } from "@heroicons/react/16/solid";
import { cn } from "../../lib/utils";
import { useWorkspace } from "../../workspace";

interface Props {
  agentId: string | null;
  size?: number;
  /** Dark, for the agent using the app. */
  solid?: boolean;
}

/** Decorative: always put the name beside it, or on the element around it. */
export function Avatar({ agentId, size = 24, solid }: Props) {
  const { agents } = useWorkspace();
  const agent = agents.find(({ id }) => id === agentId);
  const initials = agent?.name.split(" ").map((word) => word[0]);
  return (
    <span
      className={cn("avatar", !agent && "nobody", solid && "solid")}
      style={{ width: size, height: size, fontSize: size * 0.4 }}
      aria-hidden
    >
      {initials ? initials.slice(0, 2).join("") : <UserIcon width={size * 0.6} />}
    </span>
  );
}

export function useAgentName() {
  const { agents } = useWorkspace();
  return (id: string | null) => agents.find((agent) => agent.id === id)?.name ?? "Unassigned";
}
