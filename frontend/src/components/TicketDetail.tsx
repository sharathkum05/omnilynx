import { useState, type FormEvent } from "react";
import {
  errorText,
  PRIORITIES,
  STATUSES,
  suggestTriage,
  updateTicket,
  type Priority,
  type Status,
  type Suggestion,
  type Ticket,
  type TicketChanges,
} from "../api";
import { PRIORITY_LABELS, PriorityLabel, STATUS_LABELS } from "./labels";
import { PanelHeader } from "./PanelHeader";

const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

// The usual next step for each status, offered as one button.
const NEXT_STEP: Record<Status, { status: Status; label: string }> = {
  open: { status: "in_progress", label: "Start work" },
  in_progress: { status: "resolved", label: "Mark resolved" },
  resolved: { status: "open", label: "Reopen" },
};

interface Props {
  ticket: Ticket;
  onUpdated: (ticket: Ticket) => void;
  onClose: () => void;
}

export function TicketDetail({ ticket, onUpdated, onClose }: Props) {
  const [busy, setBusy] = useState<"saving" | "suggesting" | null>(null);
  const [error, setError] = useState("");
  const [newTag, setNewTag] = useState("");
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);

  async function save(changes: TicketChanges): Promise<boolean> {
    setBusy("saving");
    setError("");
    try {
      onUpdated(await updateTicket(ticket.id, changes));
      return true;
    } catch (failure) {
      setError(errorText(failure));
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function addTag(event: FormEvent) {
    event.preventDefault();
    if (newTag.trim() && (await save({ tags: [...ticket.tags, newTag] }))) setNewTag("");
  }

  async function getSuggestion() {
    setBusy("suggesting");
    setError("");
    try {
      setSuggestion(await suggestTriage(ticket.id));
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(null);
    }
  }

  async function applySuggestion({ priority, tags }: Suggestion) {
    if (await save({ priority, tags: [...ticket.tags, ...tags] })) setSuggestion(null);
  }

  const next = NEXT_STEP[ticket.status];

  return (
    <article className="panel-layout">
      <PanelHeader title={`Ticket ${ticket.id}`} onClose={onClose} />

      <div className="panel-body">
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}

        <h2>{ticket.subject}</h2>
        <p className="sender">
          <span>{ticket.customer_email}</span>
          <time dateTime={ticket.created_at}>{fullDate.format(new Date(ticket.created_at))}</time>
        </p>
        <p className="message">{ticket.body}</p>

        <div className="fields">
          <label htmlFor="status">Status</label>
          <select
            id="status"
            value={ticket.status}
            disabled={busy !== null}
            onChange={(event) => save({ status: event.target.value as Status })}
          >
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>

          <label htmlFor="priority">Priority</label>
          <select
            id="priority"
            value={ticket.priority ?? ""}
            disabled={busy !== null}
            onChange={(event) => save({ priority: event.target.value as Priority })}
          >
            {ticket.priority === null && (
              <option value="" disabled>
                Not set
              </option>
            )}
            {PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {PRIORITY_LABELS[priority]}
              </option>
            ))}
          </select>

          <label htmlFor="new-tag">Tags</label>
          <div className="tags">
            {ticket.tags.map((tag) => (
              <span className="tag" key={tag}>
                {tag}
                <button
                  aria-label={`Remove tag ${tag}`}
                  disabled={busy !== null}
                  onClick={() => save({ tags: ticket.tags.filter((other) => other !== tag) })}
                >
                  ×
                </button>
              </span>
            ))}
            <form onSubmit={addTag}>
              <input
                id="new-tag"
                placeholder="Add a tag"
                value={newTag}
                onChange={(event) => setNewTag(event.target.value)}
              />
              <button disabled={busy !== null || !newTag.trim()}>Add</button>
            </form>
          </div>
        </div>

        {suggestion ? (
          <section className="suggestion" aria-label="Suggestion">
            <p className="suggestion-values">
              <PriorityLabel priority={suggestion.priority} />
              {suggestion.tags.map((tag) => (
                <span className="tag" key={tag}>
                  {tag}
                </span>
              ))}
            </p>
            <p className="muted">
              {suggestion.source === "llm"
                ? "From the AI model. Check it before applying."
                : "From the keyword rules, because the AI model isn't available."}
            </p>
            <div className="actions">
              <button disabled={busy !== null} onClick={() => applySuggestion(suggestion)}>
                Apply
              </button>
              <button
                className="quiet"
                disabled={busy !== null}
                onClick={() => setSuggestion(null)}
              >
                Dismiss
              </button>
            </div>
          </section>
        ) : (
          <button disabled={busy !== null} onClick={getSuggestion}>
            {busy === "suggesting" ? "Suggesting…" : "Suggest priority and tags"}
          </button>
        )}
      </div>

      <footer className="panel-footer">
        <button
          className="primary"
          disabled={busy !== null}
          onClick={() => save({ status: next.status })}
        >
          {next.label}
        </button>
      </footer>
    </article>
  );
}
