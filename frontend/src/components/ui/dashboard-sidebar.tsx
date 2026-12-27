/**
 * Adapted from Dashboard Sidebar by arunjdass:
 * https://21st.dev/@arunjdass/components/dashboard-sidebar
 *
 * Changes from the original:
 * - The items are props, not sample data, and the workspace switcher is a slot.
 * - Rows are links and buttons, so they work from the keyboard.
 * - On a narrow screen it opens over the page as a sheet.
 */
import { ChevronRightIcon, XMarkIcon } from "@heroicons/react/20/solid";
import { Dialog } from "radix-ui";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { focusSidebarToggle } from "../../focus";
import { cn } from "../../lib/utils";

export interface NavItem {
  id: string;
  title: string;
  icon: ReactNode;
  /** For pages with their own address. Other items are buttons. */
  href?: string;
  badge?: number;
  shortcut?: string;
  children?: NavItem[];
}

export interface NavGroup {
  heading?: string;
  items: NavItem[];
}

const OPEN_KEY = "sidebar";
// The same width as Tailwind's `md`.
const narrowScreen = window.matchMedia("(max-width: 767.98px)");

function useNarrowScreen() {
  return useSyncExternalStore(
    (onChange) => {
      narrowScreen.addEventListener("change", onChange);
      return () => narrowScreen.removeEventListener("change", onChange);
    },
    () => narrowScreen.matches,
  );
}

/** Beside the page on a wide screen, where the choice is remembered. A sheet on a narrow one. */
export function useSidebar() {
  const narrow = useNarrowScreen();
  const [docked, setDocked] = useState(() => localStorage.getItem(OPEN_KEY) !== "closed");
  const [sheet, setSheet] = useState(false);

  return {
    narrow,
    open: narrow ? sheet : docked,
    toggle() {
      if (narrow) return setSheet(!sheet);
      localStorage.setItem(OPEN_KEY, docked ? "closed" : "open");
      setDocked(!docked);
    },
    closeSheet: () => setSheet(false),
  };
}

interface SidebarProps {
  sidebar: ReturnType<typeof useSidebar>;
  header: ReactNode;
  groups: NavGroup[];
  activeId: string;
  onSelect: (id: string) => void;
}

export function DashboardSidebar({ sidebar, header, groups, activeId, onSelect }: SidebarProps) {
  const { narrow, open, closeSheet } = sidebar;

  const content = (
    <>
      <div className="mb-4">{header}</div>
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto">
        {groups.map((group, index) => (
          <div key={group.heading ?? index}>
            {group.heading && (
              <h2 className="mb-1 px-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                {group.heading}
              </h2>
            )}
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => (
                <Row
                  key={item.id}
                  item={item}
                  activeId={activeId}
                  onSelect={(id) => {
                    closeSheet();
                    onSelect(id);
                  }}
                />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </>
  );

  if (narrow) {
    return (
      <Dialog.Root open={open} onOpenChange={(next) => !next && closeSheet()}>
        <Dialog.Portal>
          <Dialog.Overlay className="sheet-overlay fixed inset-0 z-20 bg-black/40" />
          <Dialog.Content
            id="sidebar"
            aria-describedby={undefined}
            onCloseAutoFocus={focusSidebarToggle}
            className="sheet fixed inset-y-0 left-0 z-20 flex w-[300px] max-w-[86vw] flex-col bg-card p-3 shadow-xl"
          >
            <div className="mb-2 flex items-center justify-between pl-2.5">
              <Dialog.Title className="text-[15px] font-semibold">Menu</Dialog.Title>
              <Dialog.Close className="quiet icon-button" aria-label="Close menu">
                <XMarkIcon className="size-5" aria-hidden />
              </Dialog.Close>
            </div>
            <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col">
              {content}
            </nav>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }

  return (
    <nav
      id="sidebar"
      aria-label="Main"
      inert={!open}
      className={cn(
        "h-full shrink-0 overflow-hidden border-border bg-card transition-[width,opacity] duration-300 ease-in-out motion-reduce:transition-none",
        open ? "w-[260px] border-r opacity-100" : "w-0 opacity-0",
      )}
    >
      <div className="flex h-full w-[260px] flex-col p-3">{content}</div>
    </nav>
  );
}

interface RowProps {
  item: NavItem;
  activeId: string;
  onSelect: (id: string) => void;
  level?: number;
}

function Row({ item, activeId, onSelect, level = 0 }: RowProps) {
  const { children } = item;
  const holdsActive = children?.some((child) => child.id === activeId) ?? false;
  const [open, setOpen] = useState(true);
  const active = activeId === item.id || (holdsActive && !open);

  const className = cn(
    "group flex w-full items-center gap-2.5 rounded-[6px] border-0 py-[7px] pr-2.5 text-left text-[13px] no-underline transition-colors max-md:min-h-11",
    active
      ? "bg-foreground/8 font-semibold text-foreground"
      : "bg-transparent text-muted-foreground hover:bg-foreground/5 hover:text-foreground active:bg-foreground/10",
  );
  const style = { paddingLeft: level * 18 + 10 };
  const face = (
    <>
      <span className="grid size-5 shrink-0 place-items-center" aria-hidden>
        {item.icon}
      </span>
      <span className="clip flex-1">{item.title}</span>
      {item.shortcut && (
        <kbd
          aria-hidden
          className="hidden h-5 items-center rounded-[4px] border border-border bg-background px-1.5 font-sans text-[11px] font-medium text-muted-foreground group-hover:inline-flex group-focus-visible:inline-flex"
        >
          {item.shortcut}
        </kbd>
      )}
      {Boolean(item.badge) && (
        <span className="grid h-5 min-w-5 place-items-center rounded-full bg-foreground/8 px-1.5 text-[11px] font-semibold text-foreground tabular-nums">
          {item.badge?.toLocaleString()}
        </span>
      )}
      {children && (
        <ChevronRightIcon
          aria-hidden
          className={cn(
            "size-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none",
            open && "rotate-90",
          )}
        />
      )}
    </>
  );

  if (!children) {
    const props = {
      className,
      style,
      "aria-current": active ? ("page" as const) : undefined,
      onClick: () => onSelect(item.id),
    };
    return (
      <li>
        {item.href ? (
          <a href={item.href} {...props}>
            {face}
          </a>
        ) : (
          <button {...props}>{face}</button>
        )}
      </li>
    );
  }

  return (
    <li>
      <button className={className} style={style} aria-expanded={open} onClick={() => setOpen(!open)}>
        {face}
      </button>
      <div
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-300 ease-in-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <ul className="relative flex min-h-0 flex-col gap-0.5 overflow-hidden">
          <span
            aria-hidden
            className="absolute inset-y-0 border-l border-border"
            style={{ left: level * 18 + 19.5 }}
          />
          {children.map((child) => (
            <Row
              key={child.id}
              item={child}
              activeId={activeId}
              onSelect={onSelect}
              level={level + 1}
            />
          ))}
        </ul>
      </div>
    </li>
  );
}
