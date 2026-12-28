import { XMarkIcon } from "@heroicons/react/20/solid";
import { Dialog } from "radix-ui";
import { useState, type FormEvent } from "react";
import { ApiError, createTicket, errorText, type NewTicket, type Ticket } from "../api";
import { useReturnFocus } from "../focus";

interface Props {
  onCreated: (ticket: Ticket) => void;
  onCancel: () => void;
}

export function CreateDialog({ onCreated, onCancel }: Props) {
  const [values, setValues] = useState<NewTicket>({ customer_email: "", subject: "", body: "" });
  const [error, setError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const returnFocus = useReturnFocus();

  const fieldErrors = error instanceof ApiError ? error.fields : {};
  const hasFieldErrors = Object.keys(fieldErrors).length > 0;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      onCreated(await createTicket(values));
    } catch (failure) {
      setError(failure);
      setSaving(false);
    }
  }

  function field(name: keyof NewTicket) {
    return {
      id: name,
      value: values[name],
      "aria-invalid": Boolean(fieldErrors[name]),
      "aria-describedby": fieldErrors[name] ? `${name}-error` : undefined,
      onChange: (event: { target: { value: string } }) =>
        setValues((current) => ({ ...current, [name]: event.target.value })),
    };
  }

  function fieldError(name: keyof NewTicket) {
    return (
      fieldErrors[name] && (
        <p className="field-error" id={`${name}-error`}>
          {fieldErrors[name]}
        </p>
      )
    );
  }

  // noValidate: the server owns the rules, so the browser doesn't repeat them.
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onCancel()}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay">
          <Dialog.Content
            className="dialog create-dialog"
            aria-describedby={undefined}
            onCloseAutoFocus={returnFocus}
            // A stray click outside shouldn't throw away a half-written ticket.
            onInteractOutside={(event) => event.preventDefault()}
          >
            <form onSubmit={submit} noValidate>
              <header className="dialog-header">
                <Dialog.Title>Create ticket</Dialog.Title>
                <Dialog.Close className="quiet icon-button end" aria-label="Close" type="button">
                  <XMarkIcon className="size-5" />
                </Dialog.Close>
              </header>

              <div className="create">
                {error !== null && (
                  <div className="error" role="alert">
                    {hasFieldErrors ? "Please fix the fields below." : errorText(error)}
                  </div>
                )}

                <label htmlFor="customer_email">Customer email</label>
                <input type="email" autoFocus {...field("customer_email")} />
                {fieldError("customer_email")}

                <label htmlFor="subject">Subject</label>
                <input {...field("subject")} />
                {fieldError("subject")}

                <label htmlFor="body">Message</label>
                <textarea rows={7} {...field("body")} />
                {fieldError("body")}

                <p className="muted" role="status">
                  {saving ? (
                    <span className="ai-wait">
                      <span className="luma-spin small" aria-hidden>
                        <span />
                        <span />
                      </span>
                      AI is reading the ticket and setting the priority…
                    </span>
                  ) : (
                    "The priority, type and tags are set automatically from the subject and message."
                  )}
                </p>
              </div>

              <footer className="dialog-footer">
                <button type="button" className="quiet" onClick={onCancel}>
                  Cancel
                </button>
                <button className="primary" disabled={saving}>
                  {saving ? "Creating…" : "Create"}
                </button>
              </footer>
            </form>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
