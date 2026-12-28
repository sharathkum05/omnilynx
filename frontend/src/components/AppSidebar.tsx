import {
  ChartBarIcon,
  ChevronDoubleUpIcon,
  ListBulletIcon,
  MagnifyingGlassIcon,
  UserCircleIcon,
  UserPlusIcon,
  UsersIcon,
  ViewColumnsIcon,
} from "@heroicons/react/24/outline";
import { ChevronUpDownIcon } from "@heroicons/react/20/solid";
import type { ReactNode } from "react";
import { useTicketCounts } from "../pages";
import { mainQueues, teamQueues, type Queue } from "../queues";
import { routeTo, VIEW_TITLES, VIEWS, type View } from "../route";
import { total, UNRESOLVED } from "../tickets";
import { useWorkspace } from "../workspace";
import { agentOptions } from "./pickers";
import { Avatar, useAgentName } from "./ui/Avatar";
import { DashboardSidebar, type useSidebar } from "./ui/dashboard-sidebar";
import { Picker } from "./ui/menus";

const icon = { className: "size-[18px]" };

const ICONS: Record<string, ReactNode> = {
  summary: <ChartBarIcon {...icon} />,
  board: <ViewColumnsIcon {...icon} />,
  list: <ListBulletIcon {...icon} />,
  mine: <UserCircleIcon {...icon} />,
  unassigned: <UserPlusIcon {...icon} />,
  urgent: <ChevronDoubleUpIcon {...icon} />,
};

const SEARCH_KEYS = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K";

interface Props {
  sidebar: ReturnType<typeof useSidebar>;
  view: View;
  /** The queue on screen, if the filters match one. */
  queue: Queue | undefined;
  onView: (view: View) => void;
  onQueue: (queue: Queue) => void;
  onSearch: () => void;
  onAgent: (id: string) => void;
}

export function AppSidebar({ sidebar, view, queue, onView, onQueue, onSearch, onAgent }: Props) {
  const { agents, me } = useWorkspace();
  const name = useAgentName();
  const counts = useTicketCounts(UNRESOLVED);
  const main = mainQueues(me);
  const team = teamQueues(agents);

  const count = (where: Parameters<typeof total>[1]) => (counts ? total(counts, where) : undefined);
  const badges: Record<string, number | undefined> = {
    mine: count((row) => row.assignee === me),
    unassigned: count((row) => row.assignee === null),
    urgent: count((row) => row.priority === "urgent"),
  };

  function select(id: string) {
    const chosen = [...main, ...team].find((other) => other.id === id);
    if (chosen) onQueue(chosen);
    else if (id === "search") onSearch();
    else onView(id as View);
  }

  return (
    <DashboardSidebar
      sidebar={sidebar}
      activeId={queue?.id ?? view}
      onSelect={select}
      header={
        me && (
          <Picker
            name="Working as"
            className="agent-switcher"
            value={me}
            options={agentOptions(agents)}
            onChange={onAgent}
          >
            <Avatar agentId={me} size={32} solid />
            <span className="min-w-0 flex-1">
              <span className="clip block text-[13px] font-semibold">{name(me)}</span>
              <span className="block text-xs text-muted-foreground">Customer support</span>
            </span>
            <ChevronUpDownIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </Picker>
        )
      }
      groups={[
        {
          items: [
            {
              id: "search",
              title: "Search",
              icon: <MagnifyingGlassIcon {...icon} />,
              shortcut: SEARCH_KEYS,
            },
            ...VIEWS.map((id) => ({
              id,
              title: VIEW_TITLES[id],
              icon: ICONS[id],
              href: routeTo(id),
            })),
          ],
        },
        {
          heading: "Queues",
          items: [
            ...main.map(({ id, title }) => ({ id, title, icon: ICONS[id], badge: badges[id] })),
            {
              id: "team",
              title: "Team",
              icon: <UsersIcon {...icon} />,
              children: team.map(({ id, title, filters: { assignee } }) => ({
                id,
                title,
                icon: <Avatar agentId={assignee[0]} size={20} />,
                badge: count((row) => row.assignee === assignee[0]),
              })),
            },
          ],
        },
      ]}
    />
  );
}
