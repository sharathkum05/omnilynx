# Ticket triage inbox

A small web app for support agents to see incoming tickets, find the ones that matter, and move them to resolved. The interactions are modelled on Jira, and the look is plain black, white and grey, so the only color on screen, red, means urgent or failed.

**Live demo:** https://ticket-triage-seven.vercel.app. It holds sample data and has no login, so anyone with the link can edit it.

- **Board:** a column per status, with drag and drop and swimlanes by assignee, priority or type.
- **List:** a sortable table where status, priority, type and assignee can be changed in place.
- **Ticket window:** the message, comments and full history on the left, and the details on the right. Each ticket has its own link.
- **Summary:** totals, workload per person and recent activity. Each number opens the tickets behind it.
- **Sidebar:** the queues agents work from (assigned to me, unassigned, high priority, and one per teammate), each with a live count.

Press `Cmd+K` or `Ctrl+K` to find any ticket, `C` to create one, and `/` to filter the page you are on. On the board, `Shift` and an arrow key moves the focused card.

## Stack

| Layer | Technology | How it is used |
|---|---|---|
| Frontend | React 19, TypeScript, Vite | A single-page app that calls the API with `fetch` |
| UI | [21st.dev](https://21st.dev) components, Radix UI, dnd-kit, Heroicons, Tailwind CSS 4 and plain CSS | 21st.dev for the sidebar and board design, Radix for accessible menus and dialogs, dnd-kit for dragging |
| Backend | Python, FastAPI, Pydantic 2, Uvicorn | A REST API that returns JSON |
| Database | Postgres, on Neon when hosted | Plain SQL through `psycopg` 3, with no ORM |
| LLM (optional) | OpenAI `gpt-6-luna` through the OpenAI Python library | Sets the priority and tags of a new ticket |
| Tests | pytest and FastAPI's `TestClient` | Test the API on a real Postgres database |
| Hosting | Vercel and Neon | Vercel runs the FastAPI app, which also serves the built frontend |

**How a request travels:** React → FastAPI route ([`main.py`](backend/app/main.py)) → Pydantic validation ([`schemas.py`](backend/app/schemas.py)) → SQL ([`db.py`](backend/app/db.py)) → Postgres.

- **FastAPI and Pydantic** check each request against typed models before any route code runs. The same models shape the responses and produce the OpenAPI docs at `/docs`.
- **The database layer** is one file. Values are always passed as query parameters, never put into the SQL text. Generated columns and indexes back every sort order.
- **The frontend's state** is React hooks, with no state or routing library. [`store.ts`](frontend/src/store.ts) keeps one copy of each loaded ticket, so an edit shows in every view at once. [`route.ts`](frontend/src/route.ts) keeps the view and open ticket in the URL.

## Run it

You need Python 3.10+, Node 20.19+ or 22.12+, `make`, and Postgres. The included `compose.yaml` runs Postgres in Docker.

```bash
git clone https://github.com/sharathkum05/omnilynx-coding-assessment.git
cd omnilynx-coding-assessment
docker compose up -d --wait
make run
```

Open http://localhost:8000. The first `make run` installs everything, builds the frontend, creates the tables and loads 20 sample tickets. After that, it installs or rebuilds only what has changed.

- **Already have Postgres 14 or newer?** Skip the `docker compose` line. `make run` creates a database called `ticket_triage` on `localhost`, using your own username. For a different server or login, copy `.env.example` to `.env` and set `DATABASE_URL`.
- **To start over,** stop the app and delete the database with `docker compose down -v`, or `dropdb ticket_triage` if you use your own Postgres.
- **To run the tests,** use `make test`. They use their own database, `ticket_triage_test`, because they drop its tables. Set `TEST_DATABASE_URL` to use a different one.
- **To try 100,000 tickets,** run `make 100k` and open http://localhost:8000/100k. The tickets are made up and go in their own database, `ticket_triage_100k`, so your normal one isn't touched. Making them takes a few seconds the first time.

**Optional:** to have an LLM set priorities and tags, copy `.env.example` to `.env`, add your key as `OPENAI_API_KEY`, and restart. Without a key, the keyword rules do it.

## Hosting

The demo runs on Vercel, with a Postgres database hosted by Neon. The code is the same as on a laptop; only the database address changes. The 100,000 tickets are at https://ticket-triage-seven.vercel.app/100k, in a second database on the same Neon server.

- **Choosing the database:** the app connects to `DATABASE_URL`. If it isn't set, it uses `postgresql://localhost/ticket_triage`.
- **First start:** the app creates its tables and loads the sample tickets, the same as locally.
- **LLM:** set `OPENAI_API_KEY` in the Vercel project. Without it, the keyword rules set every priority.
- **Deploying:** connect a Postgres database to the Vercel project, then run `npx vercel deploy --prod`. The build is set up in `pyproject.toml` and `vercel.json`.

## Data model

There are four tables. `tickets` holds the current state:

| Column | Notes |
|---|---|
| `id` | Integer key, shown as `t_001` in the API |
| `customer_email`, `subject`, `body` | Required |
| `created_at` | UTC, ISO 8601 |
| `status` | `open`, `in_progress` or `resolved` |
| `priority` | `low`, `medium` or `high`; can be null, as in the brief |
| `priority_source` | `llm` or `rules`, whichever set the priority; null for the samples and once an agent picks another priority |
| `tags` | JSON array of strings |
| `type` | `incident`, `question` or `request` |
| `assignee` | An agent's ID, or null |

`activity` holds each ticket's comments and field changes: who, when, and the old and new values.

`decisions` holds how each new ticket got its priority: the LLM or the rules, the answer, how long it took, what it cost, and why the LLM wasn't used. `settings` holds the LLM's prompt once someone has changed it.

The UI shows `t_001` as `SUP-1`, which is easier to say and search for.

The database also enforces the allowed statuses and priorities with `CHECK` constraints. It computes a few extra columns itself, such as a number for each priority, so that every sort order has an index. An older database gets these columns the next time the app starts.

## API

| Request | What it does |
|---|---|
| `GET /api/tickets` | One page of tickets, and a `next_cursor` for the page after it |
| `GET /api/tickets/counts` | How many tickets there are of each status, priority, type and assignee |
| `GET /api/tickets/{id}` | One ticket |
| `POST /api/tickets` | Creates a ticket from `customer_email`, `subject` and `body` |
| `PATCH /api/tickets/{id}` | Changes `subject`, `status`, `priority`, `type`, `assignee` or `tags`; fields left out stay the same |
| `GET /api/tickets/{id}/activity` | The ticket's comments and changes, newest first |
| `POST /api/tickets/{id}/comments` | Adds an internal comment |
| `GET /api/activity?limit=` | Recent activity across all tickets |
| `GET /api/agents` | The support team |
| `GET /api/100k/tickets`, and `/counts`, `/{id}` and `/{id}/activity` under it | The same as the four `GET /api/tickets` requests, for the 100,000 made-up tickets |
| `POST /api/tickets/{id}/suggest` | Suggests a priority and up to 3 tags without saving them |
| `GET /api/ai` | The LLM's prompt and settings, and whether there is a key |
| `PUT /api/ai/prompt` | Changes the prompt |
| `POST /api/ai/test` | Tries a prompt on a ticket without saving anything |
| `GET /api/ai/decisions?limit=` | How the newest tickets got their priority |

The list and the counts take the filters `status`, `priority`, `type`, `assignee` and `q`. Repeat a filter to allow several values, such as `status=open&status=in_progress`. Use `priority=none` and `assignee=unassigned` for empty fields. The list also takes:

- `sort`: `inbox` (the default), `key`, `type`, `subject`, `status`, `priority`, `assignee`, `customer` or `received`; add `descending=true` to reverse it
- `limit`: 1 to 100, 50 by default
- `page`: a page number, starting at 1
- `cursor`: instead of `page`, the last response's `next_cursor` with the same filters and sort. It is null on the last page.

Changes and comments can carry an `X-Agent` header with an agent's ID, which is recorded in the history.

Bad input returns 422 and an unknown ticket returns 404. Every error has the same shape, so the UI can show each message next to its field:

```json
{ "error": { "message": "Please check the highlighted fields", "fields": { "subject": "This field can't be empty" } } }
```

FastAPI also serves interactive docs at `/docs`.

## Priority rules

These rules set a new ticket's priority when the [LLM](#stretch-goal-an-llm-sets-the-priority-and-tags) can't, and always for the sample tickets. The LLM's prompt uses the same three definitions. A ticket is high for any one of three reasons:

| Priority | The rule | Words that trigger it |
|---|---|---|
| **High** | The customer can't use the product at all | outage, site is down, can't log in, locked out |
| | Money or data is at risk | charged twice, duplicate payment, payment failed, data loss, security breach, hacked |
| | A deadline is close | production launch, go live, deadline, by tomorrow, need this today, time-sensitive |
| **Medium** | Part of the product has a problem, or no rule matches | error, crashes, not working, broken, slow |
| **Low** | Nothing is wrong, so it can wait | how do I, feedback, feature request, suggestion, typo |

How a ticket is checked:

1. The app reads the subject and body and looks for whole words and phrases, ignoring upper and lower case.
2. It checks high, then medium, then low. The first match wins, so the most severe problem in a ticket decides its priority.
3. If nothing matches, the ticket is medium, because the rules don't know and a person should look.

For example, "Charged twice this month" and "Prod launch tomorrow, need a higher API limit" are high, "Export to CSV is broken" is medium, and "How do I add a teammate?" is low. "How do I fix this error?" is medium, because a problem outranks a question.

Agents can change the priority at any time. The full list is in [`backend/app/priority.py`](backend/app/priority.py).

What the rules can't do:

- **Read context.** "This is not an outage" is still high. I accepted that because a false alarm costs an agent a moment, while a missed outage costs much more.
- **Trust the word "urgent".** Anyone can type it, so on its own it changes nothing. The ticket has to say what is wrong or what is due.
- **Work out dates.** "By tomorrow" is high, but "by January 5" is medium, because the rules match words and don't compare dates.
- **Understand other languages.** They are English only.

A ticket's type is always set by rules, in a similar way: something broken, charged wrongly or down is an incident, "how do I" makes it a question, and anything else is a request.

## Key decisions and tradeoffs

- **Three priority levels instead of the four in the brief.** `urgent` and `high` are one level here, called `high`, so agents have one top level to work through and the rules have fewer lines to draw. The cost is that an outage and a single failed login get the same priority, and the API rejects `urgent` as invalid.
- **Radix UI and dnd-kit for the hard parts.** Radix handles focus and keyboard use in menus and dialogs, and dnd-kit handles dragging by mouse and touch. From the keyboard, Shift and an arrow key moves a card in one step, which is quicker than picking it up, moving it and dropping it. I didn't use Atlassian's own library, Atlaskit, because its design licence restricts use outside Atlassian products.
- **Cards can't be reordered by hand.** Jira lets you rank cards within a column. Here each column stays in triage order, so the most urgent ticket is always on top. While you drag, a line shows where the card will land.
- **No logins.** The team is a fixed list, and the menu at the top of the sidebar chooses who you are working as. That is enough for assignment and history, but anyone can act as anyone.
- **The customer's message can't be edited.** Agents can fix the subject, but the message stays as the customer wrote it.
- **Tickets load a page at a time.** The list has numbered pages of 50. Each board column loads 20 cards, or 5 per swimlane, and has a Show more button, because every column has its own length. A page of 50 is about 15 KB; all 100,000 tickets at once would be about 30 MB.
- **`/100k` shows the list with 100,000 tickets.** The app doesn't link to it, so you have to type the address. It is the same list, reading from a second database on the same server, newest ticket first. The top of the page shows how big the last page was and how long it took. It is view only: its part of the API has no requests that change anything, so the data stays the same for everyone who opens it.
- **The list and the board page differently.** The list asks for a page by number, so an agent can jump anywhere. The database has to count past the earlier rows, so later pages are slower, and a ticket that arrives meanwhile can shift a row to the next page. The board continues from the last card shown (a cursor), which has neither problem but can only go forward.
- **The database filters, sorts and counts.** The browser no longer has every ticket, so totals come from their own request. With 100,000 tickets on my laptop, the API answers with the first page in about 5 ms in any sort order, and with the last page in 13 to 35 ms. The counts take about 13 ms. A search that matches nothing takes about 28 ms, because it reads every ticket. On the hosted app, from my laptop and including the trip over the internet, the first page takes about 0.1 seconds, and the last page and that search about 0.2 seconds.
- **The list can't be sorted by tags.** Tags are a list inside one column, so there is no index that would keep that order fast.
- **The loading spinner always shows when someone opens the link, but not on a quick refresh.** Opening the app in a new tab shows it for at least 1 second. After that, a refresh shows it only when the tickets take longer than 0.3 seconds, because agents refresh often and shouldn't have to wait. The cost is up to a second on the first load. On the hosted app, the server also sends the page itself, so the spinner can't cover the time the server takes to wake up.
- **Changes show before they are saved.** If a save fails, the ticket goes back to what the server has and a message says so.
- **The inbox is sorted for triage.** Unresolved tickets come first, then the most severe, then whoever has waited longest. The cost is that a brand new low-priority ticket doesn't appear at the top.
- **Postgres everywhere.** The brief allows SQLite or Postgres. The hosted app needs Postgres, because Vercel's servers have no permanent disk and a SQLite file there would lose new tickets. I use it locally and in the tests too, so what I test is what runs live. The cost is that you need Postgres running before you start the app. All the SQL is in [`db.py`](backend/app/db.py).
- **Tags are a JSON column.** The brief doesn't ask to filter by tag. If it did, I would move them to their own table.
- **Plain CSS and Tailwind side by side.** Tailwind styles the sidebar, top bar, search window and board, which came from or were built around Tailwind components. The rest is plain CSS, and both read the same color variables. A next step would be to use one styling approach.
- **The server owns validation.** The form shows the server's messages instead of repeating the rules in React. The cost is one request to find out about a mistake.
- **One process serves the API and the built frontend.** That keeps setup short and avoids CORS.

## Stretch goal: an LLM sets the priority and tags

This is the stretch goal I picked. When a ticket is created, the backend asks OpenAI for a priority and up to 3 tags. If that fails or takes longer than 5 seconds, the keyword rules decide.

1. The backend sends the system prompt and the ticket's subject and body to `gpt-6-luna`.
2. The model answers in a fixed format, where the priority can only be `low`, `medium` or `high`.
3. The backend checks the answer again and saves the ticket. The model never touches the database.
4. With no key, an error, a slow answer or an invalid one, the backend uses the [priority rules](#priority-rules) instead. The ticket is created either way.
5. The ticket says **Set by AI** or **Set by keyword rules** under its priority, until an agent picks another one.

The code is in [`suggest.py`](backend/app/suggest.py). In a ticket, **Suggest priority and tags** runs the same steps again, for example after the subject changes, and saves nothing until the agent clicks Apply.

**The AI settings page is at `/ai`.** The app doesn't link to it, so you have to type the address. There you can:

- edit the system prompt, or go back to the default
- test a ticket and compare the LLM's answer with the rules' answer, without saving anything
- see the last 20 tickets: whether the LLM or the rules decided, how long it took, what it cost, and why the LLM wasn't used

Decisions and tradeoffs:

- **Creating a ticket can take up to 5 seconds longer.** The alternative is to save the ticket first and fill in the priority later, but then a ticket could change place in the queue while an agent is looking at it.
- **The limit covers the whole call.** The OpenAI library restarts its own timeout at each network step, so I added one around all of it. There are no retries.
- **Part of the prompt can't be edited.** The three allowed priorities and the instruction to ignore commands inside a ticket are always added by the code.
- **The cost of each answer is worked out in the app.** OpenAI returns the number of tokens, not a price, so [`suggest.py`](backend/app/suggest.py) holds the model's prices. They need updating if OpenAI changes them. A failed or timed-out call shows no cost, although OpenAI may still charge for it.
- **`/ai` has no login.** Anyone who knows the address can change the prompt, and each test uses the owner's OpenAI credit. The API key is only on the server and is never sent to the browser.
- **Privacy:** with a key set, each new ticket's subject and body go to OpenAI, with a request not to store the response. The customer's email address field is not sent.

The tests run the real OpenAI library against a local stand-in server, including slow, failed and invalid answers.

## With another day

1. Full-text search in place of `ILIKE`, which still reads every ticket when little matches.
2. Protection when two agents edit the same ticket. Today the last save wins.
3. Logins, so the history can be trusted.
4. A labelled set of tickets to measure how often the rules and the LLM are right.
5. Frontend tests for the main flow.

## Credits

- The sidebar is adapted from [Dashboard Sidebar by arunjdass](https://21st.dev/@arunjdass/components/dashboard-sidebar). The changes are listed at the top of [`dashboard-sidebar.tsx`](frontend/src/components/ui/dashboard-sidebar.tsx).
- The board's look is adapted from [Kanban Board by themeocean](https://21st.dev/@themeocean/components/kanban-board). The changes are listed at the top of [`kanban-board.tsx`](frontend/src/components/ui/kanban-board.tsx).
- The loading spinner is adapted from [Luma Spin by theritikk](https://21st.dev/@theritikk/components/luma-spin). It is in [`index.html`](frontend/index.html), so it can show before the app's JavaScript arrives.

## Time spent

<!-- TODO(Sharath): replace with your real number before sending. -->
_To be filled in._

## Where I used AI tools

- **Synthetic data:** the first place I used AI was to draft the sample data: the 20 tickets and their comments in [`seed.py`](backend/app/seed.py), and the text templates in [`bulk.py`](backend/app/bulk.py) that a script combines into 100,000 tickets. None of it is real customer data. Priorities and types aren't written into the data; the app's own rules set them when it loads.
- **UI:** I chose the sidebar, board and loading spinner components from [21st.dev](https://21st.dev), a library of community React components, and used Claude to adapt them to this app. All three are listed under [Credits](#credits).
- **Code, tests and docs:** I used Claude to plan the work and to write the code, the tests and this README.
- **Inside the app:** OpenAI sets the priority and tags of new tickets when a key is set, as described under [the stretch goal](#stretch-goal-an-llm-sets-the-priority-and-tags).
