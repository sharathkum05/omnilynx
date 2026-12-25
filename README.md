# Ticket triage inbox

A small web app for support agents to see incoming tickets, find the ones that matter, and move them to resolved. The layout and interactions are modelled on Jira.

**Live demo:** https://ticket-triage-seven.vercel.app. It holds sample data and has no login, so anyone with the link can edit it.

- **Board:** a column per status, with drag and drop and swimlanes by assignee, priority or type.
- **List:** a sortable table where status, priority, type and assignee can be changed in place.
- **Ticket window:** the message, comments and full history on the left, and the details on the right. Each ticket has its own link.
- **Summary:** totals, workload per person and recent activity. Each number opens the tickets behind it.

Press `C` to create a ticket and `/` to search.

**Stack:** Python and FastAPI on the backend, with SQLite locally and Postgres when hosted; React, TypeScript and Vite on the frontend.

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

## Hosting

The demo runs on Vercel, with a Postgres database from Neon. Vercel's servers have no permanent disk, so a SQLite file would lose new tickets.

- **Choosing the database:** if `DATABASE_URL` is set, the app uses Postgres. Otherwise it uses the SQLite file. `TICKETS_DB` picks a different SQLite file and wins over both.
- **First start:** the app creates its tables and loads the sample tickets, the same as locally.
- **Suggestions:** the demo has no Anthropic key, so they come from the keyword rules.
- **Deploying:** connect a Postgres database to the Vercel project, then run `npx vercel deploy --prod`. The build is set up in `pyproject.toml` and `vercel.json`.

To run the tests on Postgres, use an empty database, because the tests drop its ticket tables:

```bash
TEST_DATABASE_URL=postgresql://localhost/ticket_tests make test
```

## Data model

There are two tables. `tickets` holds the current state:

| Column | Notes |
|---|---|
| `id` | Integer key, shown as `t_001` in the API |
| `customer_email`, `subject`, `body` | Required |
| `created_at` | UTC, ISO 8601 |
| `status` | `open`, `in_progress` or `resolved` |
| `priority` | `low`, `medium` or `high`; can be null, as in the brief |
| `tags` | JSON array of strings |
| `type` | `incident`, `question` or `request` |
| `assignee` | An agent's ID, or null |

`activity` holds each ticket's comments and field changes: who, when, and the old and new values.

The UI shows `t_001` as `SUP-1`, which is easier to say and search for.

The database also enforces the allowed statuses and priorities with `CHECK` constraints.

## API

| Request | What it does |
|---|---|
| `GET /api/tickets?status=&priority=&q=` | Lists tickets. Leave out any filter you don't need; the rest combine with AND. |
| `POST /api/tickets` | Creates a ticket from `customer_email`, `subject` and `body` |
| `PATCH /api/tickets/{id}` | Changes `subject`, `status`, `priority`, `type`, `assignee` or `tags`; fields left out stay the same |
| `GET /api/tickets/{id}/activity` | The ticket's comments and changes, newest first |
| `POST /api/tickets/{id}/comments` | Adds an internal comment |
| `GET /api/activity?limit=` | Recent activity across all tickets |
| `GET /api/agents` | The support team |
| `POST /api/tickets/{id}/suggest` | Suggests a priority and up to 3 tags without saving them |

Changes and comments can carry an `X-Agent` header with an agent's ID, which is recorded in the history.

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

A ticket's type is set the same way: the words that make a ticket high priority also make it an incident, "how do I" makes it a question, and anything else is a request.

Keywords can't read context, so "this is not an outage" is still marked high. I accepted that because a false alarm costs an agent a moment, while a missed outage costs much more. The rules are also English only.

## Key decisions and tradeoffs

- **Three priority levels instead of the four in the brief.** I merged `urgent` into `high`, so agents have one top level to work through and the rules have fewer lines to draw. The cost is that an outage and a single failed login get the same priority, and the API rejects `urgent` as invalid.
- **Radix UI and dnd-kit for the hard parts.** Radix handles focus and keyboard use in menus and dialogs, and dnd-kit does the same for dragging: Space picks up a card and the arrow keys move it. I didn't use Atlassian's own library, Atlaskit, because its design licence restricts use outside Atlassian products.
- **Cards can't be reordered by hand.** Jira lets you rank cards within a column. Here each column stays in triage order, so the most urgent ticket is always on top.
- **No logins.** The team is a fixed list, and the picture in the top corner chooses who you are working as. That is enough for assignment and history, but anyone can act as anyone.
- **The customer's message can't be edited.** Agents can fix the subject, but the message stays as the customer wrote it.
- **The browser filters the tickets.** It needs all of them for the board and the summary anyway, so filtering there is instant. The API's own filters are still available to other callers. With pagination, filtering would move back to the server.
- **Changes show before they are saved.** If a save fails, the ticket goes back to what the server has and a message says so.
- **The inbox is sorted for triage.** Unresolved tickets come first, then the most severe, then whoever has waited longest. The cost is that a brand new low-priority ticket doesn't appear at the top.
- **SQLite locally, Postgres when hosted.** Reviewers have nothing to set up, and the hosted tickets survive restarts. Both use the same plain SQL, all in [`db.py`](backend/app/db.py). The cost is a few places where the two databases differ, such as locking and case-insensitive search, so the tests need to run on both.
- **Tags are a JSON column.** The brief doesn't ask to filter by tag. If it did, I would move them to their own table.
- **Mostly plain CSS.** Tailwind and Framer Motion are there only for the sidebar, which is adapted from an existing component. A next step would be to use one styling approach.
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

1. Pagination, with full-text search in place of `LIKE`.
2. Protection when two agents edit the same ticket. Today the last save wins.
3. Logins, so the history can be trusted.
4. A labelled set of tickets to measure how often the rules and the LLM are right.
5. Frontend tests for the main flow.

## Credits

The sidebar is adapted from [Sidebar by Manu Arora](https://21st.dev/@manuarora700/components/sidebar). The changes are listed at the top of [`sidebar.tsx`](frontend/src/components/ui/sidebar.tsx).

## Time spent

<!-- TODO(Sharath): replace with your real number before sending. -->
_To be filled in._

## Where I used AI tools

I used Claude to plan the work and to write the code, tests and this README. The app itself also calls Claude for the optional suggestions above.
