import { ChartNoAxesColumn, Inbox, List, Plus, SquareKanban } from "lucide-react";
import type { View } from "../route";
import { Sidebar, SidebarBody, SidebarItem, SidebarTitle } from "./ui/sidebar";

interface Props {
  view: View;
  onViewChange: (view: View) => void;
  onCreate: () => void;
}

const icon = { size: 20, className: "shrink-0", "aria-hidden": true } as const;

const ITEMS = [
  { view: "summary", label: "Summary", Icon: ChartNoAxesColumn },
  { view: "board", label: "Board", Icon: SquareKanban },
  { view: "list", label: "List", Icon: List },
] as const;

export function AppSidebar({ view, onViewChange, onCreate }: Props) {
  return (
    <Sidebar>
      <SidebarBody>
        <SidebarTitle icon={<Inbox {...icon} color="var(--accent)" />}>Customer support</SidebarTitle>
        {ITEMS.map(({ view: id, label, Icon }) => (
          <SidebarItem
            key={id}
            icon={<Icon {...icon} />}
            label={label}
            aria-current={view === id ? "page" : undefined}
            onClick={() => onViewChange(id)}
          />
        ))}
        <SidebarItem icon={<Plus {...icon} />} label="Create ticket" onClick={onCreate} />
      </SidebarBody>
    </Sidebar>
  );
}
