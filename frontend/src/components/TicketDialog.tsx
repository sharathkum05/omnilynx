import { LightBulbIcon, LinkIcon, XMarkIcon as SmallXMarkIcon } from "@heroicons/react/16/solid";
import { XMarkIcon } from "@heroicons/react/20/solid";
import { Dialog, Tabs } from "radix-ui";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  addComment,
  errorText,
  suggestTriage,
  ticketActivity,
  type Activity,
  type Suggestion,
  type Ticket,
} from "../api";
import { useReturnFocus } from "../focus";
import { ticketKey } from "../tickets";
import { useWorkspace } from "../workspace";
import { ActivityFeed, fullDate } from "./ActivityFeed";
import { PriorityLabel, Tags } from "./labels";
import { AssigneePicker, PriorityPicker, StatusPicker, TypePicker } from "./pickers";
import { Avatar } from "./ui/Avatar";

// Unsent comments, so closing a ticket by accident doesn't lose one.
const drafts = new Map<string, string>();

interface Props {
  ticket: Ticket;
  /** Fades in what was set automatically, so it's noticed. */
  justCreated: boolean;
  onClose: () => void;
}

export function TicketDialog({ ticket, justCreated, onClose }: Props) {
  const { me, readOnly, update } = useWorkspace();
  const [copied, setCopied] = useState(false);
  const returnFocus = useReturnFocus();

  async function copyLink() {
    await navigator.clipboard.writeText(location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay">
          <Dialog.Content
            className={`dialog ticket-dialog ${justCreated ? "just-created" : ""}`}
            aria-describedby={undefined}
            // Focus the window itself, not the first button in it.
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              (event.currentTarget as HTMLElement).focus();
            }}
            onCloseAutoFocus={(event) => {
              const row = document.getElementById(`ticket-${ticket.id}`);
              if (!row) return returnFocus(event);
              event.preventDefault();
              // A new ticket can be far down the list. Don't lose the agent's place.
              row.focus({ preventScroll: true });
            }}
            // An error message or the scrollbar isn't a click away from the ticket.
            onPointerDownOutside={(event) => {
              const target = event.target as HTMLElement;
              const onScrollbar = event.detail.originalEvent.offsetX > target.clientWidth;
              if (target.closest(".toasts") || onScrollbar) event.preventDefault();
            }}
            onFocusOutside={(event) => event.preventDefault()}
            // In a text field, Escape leaves the field, not the ticket.
            onEscapeKeyDown={(event) => {
              const field = event.target as HTMLElement;
              if (field.matches("input, textarea")) {
                event.preventDefault();
                field.blur();
              }
            }}
          >
            <header className="dialog-header">
              <TypePicker ticket={ticket} iconOnly />
              <Dialog.Title className="key">{ticketKey(ticket.id)}</Dialog.Title>
              <button className="quiet end" onClick={copyLink}>
                <LinkIcon className="size-4" /> {copied ? "Link copied" : "Copy link"}
              </button>
              <Dialog.Close className="quiet icon-button" aria-label="Close">
                <XMarkIcon className="size-5" />
              </Dialog.Close>
            </header>

            <div className="ticket-body">
              <div className="ticket-main">
                <Subject ticket={ticket} />
                <h3>Message</h3>
                <p className="message">{ticket.body}</p>
                {!readOnly && <Triage ticket={ticket} />}
                <Timeline ticket={ticket} />
              </div>

              <aside className="ticket-side" aria-label="Details">
                <StatusPicker ticket={ticket} />
                <dl>
                  <Detail name="Assignee">
                    <AssigneePicker ticket={ticket} />
                    {!readOnly && ticket.assignee !== me && (
                      <button className="link" onClick={() => update(ticket, { assignee: me })}>
                        Assign to me
                      </button>
                    )}
                  </Detail>
                  <Detail name="Priority">
                    <PriorityPicker ticket={ticket} />
                    {ticket.priority_source && (
                      <p className="set-by">
                        {ticket.priority_source === "llm" ? "Set by AI" : "Set by keyword rules"}
                      </p>
                    )}
                  </Detail>
                  <Detail name="Type">
                    <TypePicker ticket={ticket} />
                  </Detail>
                  <Detail name="Tags">
                    {readOnly ? <Tags tags={ticket.tags} /> : <TagEditor ticket={ticket} />}
                  </Detail>
                  <Detail name="Customer">
                    <span className="plain">{ticket.customer_email}</span>
                  </Detail>
                  <Detail name="Received">
                    <time className="plain" dateTime={ticket.created_at}>
                      {fullDate.format(new Date(ticket.created_at))}
                    </time>
                  </Detail>
                </dl>
              </aside>
            </div>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Detail({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Click to edit. Enter or leaving the field saves; Escape cancels. */
function Subject({ ticket }: { ticket: Ticket }) {
  const { readOnly, update } = useWorkspace();
  const [editing, setEditing] = useState(false);
  const cancelled = useRef(false);

  if (readOnly) return <h2>{ticket.subject}</h2>;
  if (!editing) {
    return (
      <h2>
        <button
          className="subject-button"
          title="Edit subject"
          onClick={() => {
            cancelled.current = false;
            setEditing(true);
          }}
        >
          {ticket.subject}
        </button>
      </h2>
    );
  }
  return (
    <input
      className="subject-input"
      aria-label="Subject"
      autoFocus
      maxLength={200}
      defaultValue={ticket.subject}
      onKeyDown={(event) => {
        if (event.key === "Escape") cancelled.current = true;
        if (event.key === "Enter") event.currentTarget.blur();
      }}
      onBlur={(event) => {
        const subject = event.currentTarget.value.trim();
        setEditing(false);
        if (!cancelled.current && subject && subject !== ticket.subject) {
          update(ticket, { subject });
        }
      }}
    />
  );
}

function TagEditor({ ticket }: { ticket: Ticket }) {
  const { update } = useWorkspace();
  const [value, setValue] = useState("");

  async function add(event: FormEvent) {
    event.preventDefault();
    if (value.trim() && (await update(ticket, { tags: [...ticket.tags, value] }))) setValue("");
  }

  return (
    <div className="tags">
      {ticket.tags.map((tag) => (
        <span className="tag" key={tag}>
          {tag}
          <button
            aria-label={`Remove tag ${tag}`}
            onClick={() => update(ticket, { tags: ticket.tags.filter((other) => other !== tag) })}
          >
            <SmallXMarkIcon className="size-3.5" />
          </button>
        </span>
      ))}
      <form onSubmit={add}>
        <input
          className="tag-input"
          aria-label="Add a tag"
          placeholder="Add a tag"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      </form>
    </div>
  );
}

function Triage({ ticket }: { ticket: Ticket }) {
  const { update } = useWorkspace();
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function suggest() {
    setBusy(true);
    setError("");
    try {
      setSuggestion(await suggestTriage(ticket.id));
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  async function apply({ priority, tags }: Suggestion) {
    if (await update(ticket, { priority, tags: [...new Set([...ticket.tags, ...tags])] })) {
      setSuggestion(null);
    }
  }

  if (!suggestion) {
    return (
      <>
        <button disabled={busy} onClick={suggest}>
          <LightBulbIcon className="size-4" />
          {busy ? "Suggesting…" : "Suggest priority and tags"}
        </button>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </>
    );
  }
  return (
    <section className="suggestion" aria-label="Suggestion">
      <p className="tags">
        <PriorityLabel priority={suggestion.priority} />
        <Tags tags={suggestion.tags} />
      </p>
      <p className="muted">
        {suggestion.source === "llm"
          ? "From the AI model. Check it before applying."
          : "From the keyword rules, because the AI model isn't available."}
      </p>
      <div className="actions">
        <button className="primary" onClick={() => apply(suggestion)}>
          Apply
        </button>
        <button className="quiet" onClick={() => setSuggestion(null)}>
          Dismiss
        </button>
      </div>
    </section>
  );
}

const TABS = [
  { id: "all", label: "All", empty: "" },
  { id: "comment", label: "Comments", empty: "No comments yet." },
  { id: "change", label: "History", empty: "No changes yet." },
];

function Timeline({ ticket }: { ticket: Ticket }) {
  const { me, readOnly, saves } = useWorkspace();
  const [entries, setEntries] = useState<Activity[] | null>(null);
  const [comment, setComment] = useState(drafts.get(ticket.id) ?? "");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    ticketActivity(ticket.id)
      .then((result) => current && setEntries(result))
      .catch((failure) => current && setError(errorText(failure)));
    return () => {
      current = false;
    };
  }, [ticket.id, saves]);

  function write(value: string) {
    setComment(value);
    drafts.set(ticket.id, value);
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setError("");
    try {
      const entry = await addComment(ticket.id, comment, me);
      setEntries((current) => [entry, ...(current ?? [])]);
      write("");
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="timeline">
      <h3>Activity</h3>
      {!readOnly && (
        <form className="comment-form" onSubmit={send}>
          <Avatar agentId={me} size={30} />
          <div>
            <textarea
              aria-label="Add a comment"
              placeholder="Add a comment. Customers can't see it."
              rows={comment ? 3 : 1}
              value={comment}
              onChange={(event) => write(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && comment.trim()) {
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
            {comment.trim() && (
              <button className="primary" disabled={sending}>
                {sending ? "Saving…" : "Comment"}
              </button>
            )}
          </div>
        </form>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}

      <Tabs.Root defaultValue="all">
        <Tabs.List className="tabs" aria-label="Show">
          {TABS.map(({ id, label }) => (
            <Tabs.Trigger key={id} value={id}>
              {label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {TABS.map(({ id, empty }) => {
          const shown = entries?.filter((entry) => id === "all" || entry.kind === id);
          return (
            <Tabs.Content key={id} value={id}>
              {shown?.length === 0 ? (
                <p className="muted">{empty}</p>
              ) : (
                shown && <ActivityFeed entries={shown} />
              )}
            </Tabs.Content>
          );
        })}
      </Tabs.Root>
    </section>
  );
}
