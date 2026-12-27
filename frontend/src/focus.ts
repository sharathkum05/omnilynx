import { useState } from "react";

/** The top bar button that shows and hides the sidebar. */
export function focusSidebarToggle() {
  document.querySelector<HTMLElement>('[aria-controls="sidebar"]')?.focus();
}

/**
 * Closes a window back to what opened it. Radix only does this for a
 * Dialog.Trigger, which these windows don't have. Pass the result to
 * onCloseAutoFocus.
 */
export function useReturnFocus() {
  const [opener] = useState(() => document.activeElement);
  return (event: Event) => {
    event.preventDefault();
    if (opener instanceof HTMLElement && opener.isConnected) {
      opener.focus({ preventScroll: true });
    } else focusSidebarToggle(); // Opened from the phone menu, which has closed.
  };
}
