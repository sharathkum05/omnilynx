import { Toast } from "radix-ui";

/** A message over the page, wherever it is scrolled to. Empty hides it. */
export function Notice({ message, onClose }: { message: string; onClose: () => void }) {
  return (
    <Toast.Provider swipeDirection="right">
      <Toast.Root
        className="toast"
        type="foreground"
        duration={8000}
        open={message !== ""}
        onOpenChange={(isOpen) => !isOpen && onClose()}
      >
        <Toast.Description>{message}</Toast.Description>
        <Toast.Close>Dismiss</Toast.Close>
      </Toast.Root>
      <Toast.Viewport className="toasts" />
    </Toast.Provider>
  );
}
