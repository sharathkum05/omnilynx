# Ticket triage inbox

A small web app for support agents to see incoming tickets, find the ones that matter, and move them to resolved.

**Stack:** Python, FastAPI and SQLite on the backend; React, TypeScript and Vite on the frontend.

## Run it

You need Python 3.10+, Node 20.19+ or 22.12+, and `make`.

```bash
git clone https://github.com/sharathkum05/omnilynx-coding-assessment.git
cd omnilynx-coding-assessment
make install
make run
```

Open http://localhost:8000. The first start creates the database and loads 20 sample tickets. To start over, stop the app and delete `backend/tickets.db`.

Run the tests with `make test`.

**Optional:** to get suggestions from an LLM, copy `.env.example` to `.env`, add an Anthropic API key, and restart. Everything works without a key.

## Data model

There is one table, `tickets`:

| Column | Notes |
|---|---|
| `id` | Integer key, shown as `t_001` in the API |
| `customer_email`, `subject`, `body` | Required |
| `created_at` | UTC, ISO 8601 |
| `status` | `open`, `in_progress` or `resolved` |
| `priority` | `low`, `medium` or `high`; can be null, as in the brief |
| `tags` | JSON array of strings |

The database also enforces the allowed statuses and priorities with `CHECK` constraints.

## API

| Request | What it does |
|---|---|
| `GET /api/tickets?status=&priority=&q=` | Lists tickets. Leave out any filter you don't need; the rest combine with AND. |
| `POST /api/tickets` | Creates a ticket from `customer_email`, `subject` and `body` |
| `PATCH /api/tickets/{id}` | Changes `status`, `priority` or `tags`; fields left out stay the same |
| `POST /api/tickets/{id}/suggest` | Suggests a priority and up to 3 tags without saving them |

Bad input returns 422 and an unknown ticket returns 404. Every error has the same shape, so the UI can show each message next to its field:

```json
{ "error": { "message": "Please check the highlighted fields", "fields": { "subject": "This field can't be empty" } } }
```

FastAPI also serves interactive docs at `/docs`.

## Priority rules

A new ticket's subject and body are checked for whole words and phrases, from most to least severe. The first level that matches wins.

| Priority | Examples | Why |
|---|---|---|
| High | outage, site is down, charged twice, data loss, security breach, can't log in, payment failed, error, not working | Harm is happening now, money or data is at risk, or a customer is blocked |
| Low | feature request, how do I, feedback, typo | Nothing is broken |
| Medium | Everything else | The rules don't know, so a person should look |

The full list is in [`backend/app/priority.py`](backend/app/priority.py).

Keywords can't read context, so "this is not an outage" is still marked high. I accepted that because a false alarm costs an agent a moment, while a missed outage costs much more. The rules are also English only.

## Key decisions and tradeoffs

- **Three priority levels instead of the four in the brief.** I merged `urgent` into `high`, so agents have one top level to work through and the rules have fewer lines to draw. The cost is that an outage and a single failed login get the same priority, and the API rejects `urgent` as invalid.
- **Two views of the same tickets.** The list is best for finding what to do next. The board has a column per status, and dragging a card changes its status. Dragging needs a mouse, so the same change can also be made in the ticket panel.
- **The inbox is sorted for triage.** Unresolved tickets come first, then the most severe, then whoever has waited longest. The cost is that a brand new low-priority ticket doesn't appear at the top.
- **SQLite with plain SQL.** Reviewers have nothing to set up, and with one table an ORM would add more code than it saves. Many agents writing at once would be a reason to move to Postgres.
- **Tags are a JSON column.** The brief doesn't ask to filter by tag. If it did, I would move them to their own table.
- **Mostly plain CSS.** Tailwind and Framer Motion are there only for the sidebar, which is adapted from an existing component. If the app grew, I would pick one styling approach.
- **The server owns validation.** The form shows the server's messages instead of repeating the rules in React. The cost is one request to find out about a mistake.
- **One process serves the API and the built frontend.** That keeps setup short and avoids CORS.
- **The list isn't paginated.** That is fine for hundreds of tickets, but not for 100,000.

## Stretch goal: LLM suggestions

In a ticket, **Suggest priority and tags** asks Claude for a priority and up to 3 tags.

- **The agent decides.** Nothing is saved until they click Apply.
- **Creating a ticket never waits for the LLM.** New tickets always get their priority from the rules.
- **It falls back to the rules** if there is no key, the call fails or takes more than about 8 seconds, or the answer isn't valid. The UI says which source was used.
- **Ticket text is treated as untrusted.** The prompt tells the model to ignore instructions inside it, and the answer must match a fixed schema.
- **Privacy:** with a key set, clicking the button sends that ticket's subject and body to Anthropic. The customer's email address field is not sent.

The tests run the real SDK against a local stand-in server, including a real timeout.

## With another day

1. Pagination, with SQLite full-text search in place of `LIKE`.
2. Protection when two agents edit the same ticket. Today the last save wins.
3. Logins, ticket assignment, and a history of who changed what.
4. A labelled set of tickets to measure how often the rules and the LLM are right.
5. Frontend tests for the main flow.

## Credits

The sidebar is adapted from [Sidebar by Manu Arora](https://21st.dev/@manuarora700/components/sidebar). The changes are listed at the top of [`sidebar.tsx`](frontend/src/components/ui/sidebar.tsx).

## Time spent

<!-- TODO(Sharath): replace with your real number before sending. -->
_To be filled in._

## Where I used AI tools

I used Claude to plan the work and to write the code, tests and this README. The app itself also calls Claude for the optional suggestions above.
