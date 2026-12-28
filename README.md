# Omnilynx coding assessment

**here is the Live demo link:** https://ticket-triage-seven.vercel.app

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

You need Python 3.10+, Node 20.19+ or 22.12+, `make`, and either Docker or your own Postgres 14+.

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

## Key decisions

1. **Postgres instead of SQLite.** The app is hosted on Vercel, which has no permanent disk, so a SQLite file there would lose tickets. I use Postgres locally and in the tests too, so what I test is what runs live.
2. **AI sets the priority, with a hard 5-second limit.** Someone is waiting while the ticket is created, so 5 seconds is the longest I let them wait. If the AI is slow, down or gives an invalid answer, keyword rules set the priority instead. An OpenAI outage never stops a ticket from being created.
3. **A small, low-cost model: OpenAI's `gpt-6-luna`.** Choosing one of three priorities and a few tags is a simple task, so it doesn't need a large model. In my test, a ticket cost about $0.00004, or roughly 4 cents per 1,000 tickets. The model's name and prices are in one file, so moving to another OpenAI model is a small change.
4. **An index for every sort order.** The database does the sorting, not the browser. With 100,000 tickets on my laptop, the first page takes about 5 ms in any order.
5. **Two kinds of pagination.** The list uses page numbers, so you can jump straight to page 2,000. The board continues from the last card shown (a cursor), so new tickets don't cause repeats or gaps.
6. **A change and its history are saved together.** Both go in one database transaction, so the history always matches what happened to the ticket.
7. **The AI settings and the 100,000-ticket test have their own pages.** They are at `/ai` and `/100k`, and the app doesn't link to them. Support agents don't need either one for their daily work, so the main app stays only about tickets.

## Tradeoffs

1. **Set the priority now, or in the background?** I set it while the ticket is being created, so every ticket is ready to sort straight away. The cost is speed: creating one can take up to 5 seconds. With many more tickets, I'd save first and let a message queue handle the AI.
2. **AI, or keep customer data in-house?** AI can understand wording that a keyword list misses, but each ticket's subject and message go to OpenAI. I don't send the customer's email address field, and I ask OpenAI not to store the response. For sensitive data, I'd use only the keyword rules or a model we host ourselves.
3. **Fast reading, or fast saving?** Support teams look at lists far more often than they create tickets, so I chose fast reading. The cost is storage and slower saves: at 100,000 tickets, the indexes take 57 MB and the tickets 26 MB. If far more tickets came in, I'd keep only the sorts people use.
4. **Jump to any page, or the same speed on every page?** I chose jumping, so later pages of the list are slower: about 5 ms for the first and up to 35 ms for the last. With millions of tickets, I'd use cursors there too.

## With another day

1. **Logins with organizations,** so each team sees only its own tickets and the history can be trusted.
2. **A message queue for the AI work,** so creating a ticket is instant and the AI can scale separately.
3. **Switching AI models from the `/ai` page.** Add other providers, such as Claude or Gemini, and compare their answers, speed and cost on the same ticket. The keys would stay on the server.
4. **A warning when two people edit the same ticket.** Today the last save wins.
5. **Frontend tests** for the main flow.

## Time spent

Around 3 to 4 hours.

## Where I used AI tools

- **Synthetic data:** AI drafted the 20 sample tickets and the text templates behind the 100,000 made-up ones.
- **Coding:** I chose the UI components and made the key decisions, and used Claude to write the code, tests and this README faster.
