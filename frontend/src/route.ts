import { useSyncExternalStore } from "react";

export const VIEWS = ["summary", "board", "list"] as const;
export type View = (typeof VIEWS)[number];

export const VIEW_TITLES: Record<View, string> = {
  summary: "Summary",
  board: "Board",
  list: "List",
};

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

/** The address holds the view and open ticket (#/board/t_001), so links and Back work. */
export function useRoute(): { view: View; ticketId?: string } {
  const [, view, ticketId] = useSyncExternalStore(subscribe, () => location.hash).split("/");
  return { view: VIEWS.find((name) => name === view) ?? "board", ticketId };
}

export const routeTo = (view: View, ticketId?: string) =>
  `#/${view}${ticketId ? `/${ticketId}` : ""}`;

export function go(view: View, ticketId?: string) {
  location.hash = routeTo(view, ticketId);
}
