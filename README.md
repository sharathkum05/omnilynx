# Omnilynx coding assessment

**Live demo:** https://ticket-triage-seven.vercel.app

Two more pages, which the app doesn't link to: [`/100k`](https://ticket-triage-seven.vercel.app/100k) shows the list with 100,000 tickets, and [`/ai`](https://ticket-triage-seven.vercel.app/ai) has the AI prompt and its recent decisions.

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, Radix UI, dnd-kit |
| Components | [Sidebar](https://21st.dev/@arunjdass/components/dashboard-sidebar), [board](https://21st.dev/@themeocean/components/kanban-board) and [loading spinner](https://21st.dev/@theritikk/components/luma-spin) adapted from 21st.dev |
| Backend | Python, FastAPI, Pydantic 2 |
| Database | Postgres with plain SQL through `psycopg` 3 |
| AI (optional) | OpenAI `gpt-6-luna` sets a new ticket's priority and tags; keyword rules take over if it fails |
| Tests | pytest, on a real Postgres database |
| Hosting | Vercel for the app, Neon for Postgres |

## Run it

You need Python 3.10+, Node 20.19+ or 22.12+, `make` and Docker.

```bash
git clone https://github.com/sharathkum05/omnilynx-coding-assessment.git
cd omnilynx-coding-assessment
docker compose up -d --wait
make run
```

Open http://localhost:8000. It starts with 20 sample tickets.

- **Already running Postgres 14 or newer?** Skip the `docker compose` line.
- **Tests:** `make test`
- **100,000 tickets:** `make 100k`, then open http://localhost:8000/100k.
- **AI priorities:** copy `.env.example` to `.env`, add your `OPENAI_API_KEY` and restart. Without a key, the keyword rules set the priority.

## Data model

| Table | What it holds |
|---|---|
| `tickets` | The current state of each ticket |
| `activity` | Comments and field changes: who, when, and the old and new values |
| `decisions` | How each new ticket got its priority: AI or rules, the time it took and the cost |
| `settings` | The AI prompt, once someone has edited it |

The columns of `tickets`:

| Column | Values |
|---|---|
| `id` | A number, shown as `t_001` in the API and `SUP-1` in the app |
| `customer_email`, `subject`, `body` | Text, required |
| `created_at` | UTC time |
| `status` | `open`, `in_progress` or `resolved` |
| `priority` | `low`, `medium` or `high`; can be null |
| `priority_source` | `llm` or `rules`; null for the samples and after a person changes the priority |
| `type` | `incident`, `question` or `request` |
| `assignee` | A team member's ID, or null |
| `tags` | A JSON list |

## Key decisions and tradeoffs

1. **AI sets the priority, with keyword rules as backup.** If OpenAI fails or takes longer than 5 seconds, the rules decide, so a ticket always gets a priority. The cost is that creating a ticket can take up to 5 seconds longer.
2. **Three priority levels instead of the brief's four.** `urgent` and `high` are both `high`, so there is one top level to work through. The cost is that an outage and a single failed login look equally important, and the API rejects `urgent`.
3. **Postgres everywhere, not SQLite.** Vercel has no permanent disk, so a SQLite file there would lose new tickets. Using Postgres locally too means I test what runs live. The cost is that Postgres has to be running before the app starts.
4. **The database sorts and pages the list, 50 tickets at a time.** With 100,000 tickets on my laptop, the first page takes about 5 ms. The last page takes 13 to 35 ms, because the database has to count past the earlier rows.
5. **The inbox puts the most urgent work first.** Unresolved tickets come first, then the highest priority, then the longest wait. The cost is that a new low-priority ticket doesn't appear at the top.
6. **No logins.** You choose who you are working as from a menu. That is enough for assigning tickets and recording history, but anyone can act as anyone.

## With another day

1. Frontend tests for the main flow.
2. Logins, so the history can be trusted.
3. A warning when two people edit the same ticket. Today the last save wins.
4. A labelled set of tickets to measure how often the AI and the rules are right.
5. Full-text search, because a search with few matches still reads every ticket.

## Time spent

Around 3 to 4 hours.

## Where I used AI tools

- **Synthetic data:** AI drafted the 20 sample tickets and the text templates behind the 100,000 made-up ones.
- **Coding:** I chose the UI components and made the key decisions, and used Claude to write the code, tests and this README faster.
