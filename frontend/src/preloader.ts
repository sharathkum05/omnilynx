import { useId, useLayoutEffect } from "react";

/** Long enough to see the spinner when someone opens the link, however fast the app loads. */
const NEW_VISIT_MS = 1000;

const waiting = new Set<string>();

/** Removes the spinner in index.html. Only the first call after a page load does anything. */
export function hidePreloader() {
  sessionStorage.setItem("visited", "yes");
  document.getElementById("preloader")?.remove();
  document.getElementById("root")?.removeAttribute("inert");
}

function finish() {
  const isNewVisit = document.documentElement.classList.contains("new-visit");
  const shownAt = performance.getEntriesByName("preloader")[0]?.startTime ?? 0;
  const left = isNewVisit ? shownAt + NEW_VISIT_MS - performance.now() : 0;
  if (left > 0) setTimeout(hidePreloader, left);
  else hidePreloader();
}

/** Keeps the spinner up until every part of the first screen has what it needs. */
export function usePreloader(isWaiting: boolean) {
  const id = useId();
  useLayoutEffect(() => {
    if (!isWaiting) return;
    waiting.add(id);
    return () => {
      waiting.delete(id);
      // One part can finish by showing another that has to load, such as a
      // board's columns. Checking after the update gives those time to join.
      queueMicrotask(() => {
        if (waiting.size === 0) finish();
      });
    };
  }, [id, isWaiting]);
}
