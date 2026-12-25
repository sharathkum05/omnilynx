import { Inbox, List, Plus, SquareKanban } from "lucide-react";
import { Sidebar, SidebarBody, SidebarItem, SidebarTitle } from "./ui/sidebar";

export type View = "list" | "board";

interface Props {
  view: View;
  onViewChange: (view: View) => void;
  onCreate: () => void;
}

const icon = { size: 20, className: "shrink-0", "aria-hidden": true } as const;

export function AppSidebar({ view, onViewChange, onCreate }: Props) {
  return (
    <Sidebar>
      <SidebarBody>
        <SidebarTitle icon={<Inbox {...icon} color="var(--accent)" />}>Ticket triage</SidebarTitle>
        <SidebarItem
          icon={<List {...icon} />}
          label="List"
          aria-current={view === "list" ? "page" : undefined}
          onClick={() => onViewChange("list")}
        />
        <SidebarItem
          icon={<SquareKanban {...icon} />}
          label="Board"
          aria-current={view === "board" ? "page" : undefined}
          onClick={() => onViewChange("board")}
        />
        <SidebarItem icon={<Plus {...icon} />} label="New ticket" onClick={onCreate} />
      </SidebarBody>
    </Sidebar>
  );
}
