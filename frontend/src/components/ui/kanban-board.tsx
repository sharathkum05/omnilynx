/**
 * Adapted from Kanban Board by themeocean: https://21st.dev/@themeocean/components/kanban-board
 *
 * Changes from the original:
 * - Only the look is here. TicketBoard owns the cards, because they load in pages
 *   and their order comes from the server.
 * - Dragging uses dnd-kit, so a swipe that starts on a card still scrolls on a phone.
 */
import type { ReactNode, Ref } from "react";
import { cn } from "../../lib/utils";

interface ColumnProps {
  /** Names the list of cards. */
  label: string;
  /** Left out in swimlanes, where one row of headings covers every lane. */
  heading?: ReactNode;
  /** A card held over this column would move here. */
  target: boolean;
  busy: boolean;
  /** Goes below the cards. */
  footer?: ReactNode;
  children: ReactNode;
  ref: Ref<HTMLDivElement>;
}

export function KanbanColumn({
  label,
  heading,
  target,
  busy,
  footer,
  children,
  ref,
}: ColumnProps) {
  return (
    <div
      ref={ref}
      className={cn(
        "flex min-w-0 flex-col rounded-2xl border px-3 pb-3 transition-colors",
        target ? "border-primary bg-foreground/7" : "border-border bg-muted",
        !heading && "pt-3",
      )}
    >
      {heading && (
        <div className="sticky top-0 z-[2] -mx-3 rounded-t-2xl bg-muted px-3">{heading}</div>
      )}
      <ul aria-label={label} aria-busy={busy} className="flex min-h-16 flex-col gap-2.5 pt-1">
        {children}
      </ul>
      {footer}
    </div>
  );
}

export function KanbanHeading({ title, count }: { title: string; count: number }) {
  return (
    <h2 className="flex items-center gap-2 px-1 pt-3 pb-2 text-sm font-semibold">
      {title}
      <span className="rounded-full bg-foreground/8 px-2 py-0.5 text-xs font-semibold tabular-nums">
        {count.toLocaleString()}
      </span>
    </h2>
  );
}

/** Shows where the held card will land. */
export function DropLine() {
  return <li aria-hidden className="h-1 shrink-0 rounded-full bg-primary" />;
}

export function KanbanCard({ lifted, children }: { lifted?: boolean; children: ReactNode }) {
  return (
    <div
      className={cn(
        "flex flex-col rounded-xl border bg-card p-3.5 text-foreground transition-colors",
        lifted
          ? "scale-103 cursor-grabbing border-primary shadow-xl motion-reduce:scale-100"
          : "border-border shadow-sm group-hover:border-foreground/30",
      )}
    >
      {children}
    </div>
  );
}
