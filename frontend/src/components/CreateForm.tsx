import { useState, type FormEvent } from "react";
import { ApiError, createTicket, errorText, type NewTicket, type Ticket } from "../api";
import { PanelHeader } from "./PanelHeader";

interface Props {
  onCreated: (ticket: Ticket) => void;
  onCancel: () => void;
}

export function CreateForm({ onCreated, onCancel }: Props) {
  const [values, setValues] = useState<NewTicket>({ customer_email: "", subject: "", body: "" });
  const [error, setError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);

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
    <form className="panel-layout" onSubmit={submit} noValidate>
      <PanelHeader title="New ticket" onClose={onCancel} />

      <div className="panel-body create">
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
        <textarea rows={10} {...field("body")} />
        {fieldError("body")}

        <p className="muted">Priority is set automatically from the subject and message.</p>
      </div>

      <footer className="panel-footer">
        <button className="primary" disabled={saving}>
          {saving ? "Creating…" : "Create ticket"}
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </footer>
    </form>
  );
}
