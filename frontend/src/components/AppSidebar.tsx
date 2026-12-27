import {
  ChartBarIcon,
  InboxIcon,
  ListBulletIcon,
  PlusIcon,
  ViewColumnsIcon,
} from "@heroicons/react/24/outline";
import type { View } from "../route";
import { Sidebar, SidebarBody, SidebarItem, SidebarTitle } from "./ui/sidebar";

interface Props {
  view: View;
  onViewChange: (view: View) => void;
  onCreate: () => void;
}

const icon = { className: "size-5 shrink-0" };

const ITEMS = [
  { view: "summary", label: "Summary", Icon: ChartBarIcon },
  { view: "board", label: "Board", Icon: ViewColumnsIcon },
  { view: "list", label: "List", Icon: ListBulletIcon },
] as const;

export function AppSidebar({ view, onViewChange, onCreate }: Props) {
  return (
    <Sidebar>
      <SidebarBody>
        <SidebarTitle icon={<InboxIcon {...icon} color="var(--accent)" />}>Customer support</SidebarTitle>
        {ITEMS.map(({ view: id, label, Icon }) => (
          <SidebarItem
            key={id}
            icon={<Icon {...icon} />}
            label={label}
            aria-current={view === id ? "page" : undefined}
            onClick={() => onViewChange(id)}
          />
        ))}
        <SidebarItem icon={<PlusIcon {...icon} />} label="Create ticket" onClick={onCreate} />
      </SidebarBody>
    </Sidebar>
  );
}
