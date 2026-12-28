import { ArrowLeftIcon } from "@heroicons/react/16/solid";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { age } from "../age";
import {
  ApiError,
  aiDecisions,
  aiSettings,
  errorText,
  savePrompt,
  testPrompt,
  type AiSettings,
  type AiTestResult,
  type Decision,
  type Suggestion,
} from "../api";
import { usePreloader } from "../preloader";
import { ticketKey } from "../tickets";
import { fullDate } from "./ActivityFeed";
import { PriorityLabel, Tags } from "./labels";

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

// One call costs far less than a cent, so rounding to cents would show $0.00.
const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumSignificantDigits: 2,
});

/** Opened at /ai. Nothing in the app links here. */
export function AiPage() {
  const [settings, setSettings] = useState<AiSettings>();
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [prompt, setPrompt] = useState("");
  const [error, setError] = useState("");
  const [loads, setLoads] = useState(0);

  usePreloader(!settings && !error);

  useEffect(() => {
    document.title = "AI settings - Ticket triage";
  }, []);

  useEffect(() => {
    let current = true;
    Promise.all([aiSettings(), aiDecisions()]).then(
      ([loaded, recent]) => {
        if (!current) return;
        setSettings(loaded);
        setPrompt(loaded.prompt);
        setDecisions(recent);
        setError("");
      },
      (failure) => current && setError(errorText(failure)),
    );
    return () => {
      current = false;
    };
  }, [loads]);

  return (
    <main className="flex h-dvh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-card px-6">
        <h1>AI settings</h1>
        <a className="back end" href="/">
          <ArrowLeftIcon className="size-4" aria-hidden /> Back to tickets
        </a>
      </header>

      <div className="page">
        {error && (
          <div className="error" role="alert">
            {error}{" "}
            <button className="link" onClick={() => setLoads(loads + 1)}>
              Try again
            </button>
          </div>
        )}
        {settings && (
          <div className="ai">
            <div className="ai-columns">
              <div className="ai-column">
                <PromptEditor
                  settings={settings}
                  prompt={prompt}
                  onPrompt={setPrompt}
                  onSaved={setSettings}
                />
                <TestBox prompt={prompt} saved={prompt.trim() === settings.prompt} />
              </div>
              <div className="ai-column">
                <Status settings={settings} />
                <Rules settings={settings} />
              </div>
            </div>
            <Decisions decisions={decisions} />
          </div>
        )}
      </div>
    </main>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="box-section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

interface PromptEditorProps {
  settings: AiSettings;
  prompt: string;
  onPrompt: (prompt: string) => void;
  onSaved: (settings: AiSettings) => void;
}

function PromptEditor({ settings, prompt, onPrompt, onSaved }: PromptEditorProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const changed = prompt.trim() !== settings.prompt;

  function edit(next: string) {
    onPrompt(next);
    setSaved(false);
    setError("");
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      onSaved(await savePrompt(prompt));
      setSaved(true);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Section title="System prompt">
      <form onSubmit={save}>
        <label className="muted" htmlFor="prompt">
          What the AI is told before it reads each ticket.
        </label>
        <textarea
          id="prompt"
          rows={17}
          value={prompt}
          disabled={saving}
          aria-invalid={error !== ""}
          aria-describedby={error ? "prompt-error" : undefined}
          onChange={(event) => edit(event.target.value)}
        />
        {error && (
          <p className="field-error" id="prompt-error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button className="primary" disabled={!changed || saving}>
            {saving ? "Saving…" : "Save"}
          </button>
          <button
            type="button"
            className="quiet"
            disabled={prompt === settings.default_prompt || saving}
            onClick={() => edit(settings.default_prompt)}
          >
            Reset to default
          </button>
          <span className="muted" role="status">
            {changed ? "Not saved yet" : saved && "Saved. New tickets use this prompt."}
          </span>
        </div>
      </form>
      <h3>Always added at the end</h3>
      <p className="fixed-prompt">{settings.fixed_prompt}</p>
    </Section>
  );
}

function TestBox({ prompt, saved }: { prompt: string; saved: boolean }) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [result, setResult] = useState<AiTestResult>();
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const fields = error instanceof ApiError ? error.fields : {};
  // A field's own message goes next to it, and anything else goes at the end.
  const general = error !== null && !fields.subject && !fields.body && errorText(error);

  async function run(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setResult(undefined);
    try {
      setResult(await testPrompt({ subject, body, prompt }));
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Test a ticket">
      <form className="ai-test" onSubmit={run}>
        <p className="muted">
          {saved
            ? "Nothing is saved, so try any wording."
            : "Nothing is saved. This uses your unsaved prompt."}
        </p>
        <label htmlFor="test-subject">Subject</label>
        <input
          id="test-subject"
          value={subject}
          aria-invalid={Boolean(fields.subject)}
          aria-describedby={fields.subject ? "test-subject-error" : undefined}
          onChange={(event) => setSubject(event.target.value)}
        />
        {fields.subject && (
          <p className="field-error" id="test-subject-error">
            {fields.subject}
          </p>
        )}
        <label htmlFor="test-body">Message</label>
        <textarea
          id="test-body"
          rows={4}
          value={body}
          aria-invalid={Boolean(fields.body)}
          aria-describedby={fields.body ? "test-body-error" : undefined}
          onChange={(event) => setBody(event.target.value)}
        />
        {fields.body && (
          <p className="field-error" id="test-body-error">
            {fields.body}
          </p>
        )}
        {general && (
          <p className="field-error" role="alert">
            {general}
          </p>
        )}
        <div className="actions">
          <button className="primary" disabled={busy}>
            {busy ? "Testing…" : "Test"}
          </button>
        </div>
      </form>
      <div role="status">
        {result && (
          <dl className="answers">
            <div>
              <dt>AI</dt>
              <dd>
                {result.llm ? (
                  <Answer answer={result.llm} />
                ) : (
                  <p>
                    {result.fallback_reason}. A new ticket would use the keyword rules&rsquo; answer.
                  </p>
                )}
                {result.duration_ms !== null && (
                  <p className="muted">
                    Took {seconds(result.duration_ms)}
                    {result.llm?.cost_usd != null &&
                      ` and cost ${dollars.format(result.llm.cost_usd)}`}
                  </p>
                )}
              </dd>
            </div>
            <div>
              <dt>Keyword rules</dt>
              <dd>
                <Answer answer={result.rules} />
              </dd>
            </div>
          </dl>
        )}
      </div>
    </Section>
  );
}

function Answer({ answer }: { answer: Suggestion }) {
  return (
    <>
      <PriorityLabel priority={answer.priority} />
      {answer.tags.length > 0 ? <Tags tags={answer.tags} /> : <p className="muted">No tags</p>}
    </>
  );
}

function Status({ settings }: { settings: AiSettings }) {
  return (
    <Section title="Status">
      <dl className="facts">
        <dt>OpenAI key</dt>
        <dd>{settings.has_key ? "Added" : "Not set"}</dd>
        <dt>Model</dt>
        <dd>{settings.model}</dd>
        <dt>Time limit</dt>
        <dd>{settings.timeout_seconds} seconds</dd>
      </dl>
      <p className="muted">
        {settings.has_key
          ? "Test a ticket to check that the key works."
          : "The keyword rules set every priority until a key is added on the server."}
      </p>
    </Section>
  );
}

function Rules({ settings }: { settings: AiSettings }) {
  return (
    <Section title="Keyword rules">
      <p className="muted">
        Used when the AI can&rsquo;t answer. Checked from urgent to low, and the first match wins.
      </p>
      <ul className="rules">
        {settings.rules.map((rule) => (
          <li key={rule.when}>
            <PriorityLabel priority={rule.priority} />
            <div>
              <p>{rule.when}</p>
              <p className="muted">Such as {rule.examples.join(", ")}</p>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Decisions({ decisions }: { decisions: Decision[] }) {
  return (
    <Section title="Recent decisions">
      {decisions.length === 0 ? (
        <p className="muted">Create a ticket to see how it got its priority.</p>
      ) : (
        <ul className="decisions">
          {decisions.map((decision) => (
            <li key={decision.ticket_id}>
              <a href={`/#/board/${decision.ticket_id}`}>
                {ticketKey(decision.ticket_id)} {decision.subject}
              </a>
              <PriorityLabel priority={decision.priority} />
              <div>
                <p>
                  {decision.source === "llm" ? "AI" : "Keyword rules"}
                  {decision.duration_ms !== null && (
                    <span className="muted"> after {seconds(decision.duration_ms)}</span>
                  )}
                </p>
                {decision.cost_usd !== null && (
                  <p className="muted">Cost {dollars.format(decision.cost_usd)}</p>
                )}
                {decision.fallback_reason && <p className="muted">{decision.fallback_reason}</p>}
              </div>
              <time
                className="muted"
                dateTime={decision.created_at}
                title={fullDate.format(new Date(decision.created_at))}
              >
                {age(decision.created_at)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
