# Omnilynx

**here is the Live demo link:** https://ticket-triage-seven.vercel.app

Two more pages, which the app doesn't link to: [`/100k`](https://ticket-triage-seven.vercel.app/100k) shows the list with 100,000 tickets, and [`/ai`](https://ticket-triage-seven.vercel.app/ai) has the AI prompt and its recent decisions.

**Stretch goal:** I picked the AI priority and tags. Hosting it and handling 100,000 tickets are extras I added so you can click through the app and test it at scale.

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

## Steps to run it

You need Python 3.10+, Node 20.19+ or 22.12+, `make`, and either Docker or your own Postgres 14+.

```bash
git clone https://github.com/sharathkum05/omnilynx.git
cd omnilynx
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
| `priority` | `low`, `medium`, `high` or `urgent`; can be null |
| `priority_source` | `llm` or `rules`; null for the samples and after a person changes the priority |
| `type` | `incident`, `question` or `request` |
| `assignee` | A team member's ID, or null |
| `tags` | A JSON list |

## Priority rules

With an OpenAI key, the AI sets a new ticket's priority using these same four definitions. Without a key, or when the AI fails, the app looks for these words in the subject and message:

| Priority | When | Words that trigger it, such as |
|---|---|---|
| **Urgent** | The whole product is down | outage, site is down, nobody can log in |
| | Money or data is at risk | charged twice, data loss, security breach |
| | Time-sensitive: something is due soon | production launch, demo this afternoon, by tomorrow |
| **High** | A technical failure stops a customer from working: the app crashes, a service is down, or login or payment fails | app is crashing, API is down, 500 error, timeout, can't log in, payment failed |
| **Medium** | Something works badly but doesn't stop them, or nothing else matches | error, broken, slow |
| **Low** | Nothing is wrong, so it can wait | how do I, feedback, feature request, typo |

- **The most severe match wins.** Urgent is checked first and low last, so "feature request" plus "outage" is urgent.
- **No match means medium,** because the rules don't know and a person should look.
- **The word "urgent" alone changes nothing.** Anyone can type it, so the ticket has to say what is wrong or what is due.
- **The rules match words, not meaning.** "This is not an outage" is still urgent. A false alarm costs an agent a moment, but a missed outage costs much more.

An agent can change the priority at any time. The full list is in [`backend/app/priority.py`](backend/app/priority.py).

## Key decisions

1. **Postgres instead of SQLite.** The app is hosted on Vercel, which has no permanent disk, so a SQLite file there would lose tickets. I use Postgres locally and in the tests too, so what I test is what runs live.
2. **AI sets the priority, with a hard 5-second limit.** Someone is waiting while the ticket is created, so 5 seconds is the longest I let them wait. If the AI is slow, down or gives an invalid answer, keyword rules set the priority instead. An OpenAI outage never stops a ticket from being created.
3. **A small, low-cost model: OpenAI's `gpt-6-luna`.** Choosing one of four priorities and a few tags is a simple task, so it doesn't need a large model. In my test, a ticket cost about $0.00005, or roughly 5 cents per 1,000 tickets. The model's name and prices are in one file, so moving to another OpenAI model is a small change.
4. **An index for every sort order.** The database does the sorting, not the browser. With 100,000 tickets on my laptop, the first page takes about 5 ms in any order.
5. **Two kinds of pagination.** The list uses page numbers, so you can jump straight to page 2,000. The board continues from the last card shown (a cursor), so new tickets don't cause repeats or gaps.
6. **A change and its history are saved together.** Both go in one database transaction, so the history always matches what happened to the ticket.
7. **The AI settings and the 100,000-ticket test have their own pages.** They are at `/ai` and `/100k`, and the app doesn't link to them. Support agents don't need either one for their daily work, so the main app stays only about tickets.
8. **A rate limit, just in case.** This repo is public and the live demo has no login, so anyone could run a script and use up my OpenAI credits. Vercel's firewall allows each visitor 30 changes a minute, such as creating or editing tickets, and stops the rest before they reach the app. Reading and searching aren't limited. An attack from many computers could still get past it, so my OpenAI account has a spending limit too.

## Tradeoffs

1. **Offset vs cursor pagination: I used both.** The list uses offset, so you can jump to any page, but page 2,000 takes about 40 ms instead of 5 ms. The board uses cursors, which stay fast and don't skip or repeat tickets, but can only move forward.
2. **Fast reads vs fast writes: I chose reads.** A support team opens and sorts lists far more often than it creates tickets, so every sort order has an index. The cost is that each new ticket updates 11 indexes, which take 57 MB against 26 MB of tickets at 100,000.
3. **Row locks vs version numbers: I chose row locks.** Each update locks its ticket for a moment, so the history is always correct. The cost is that if two people edit the same field, the last save wins with no warning. Version numbers would catch that, but people would have to redo their edit, and conflicts are rare in a team of three.
4. **Database search vs a search engine: I chose database search.** Even with 100,000 tickets, the slowest search I measured takes about 28 ms, so a tool like Elasticsearch would be one more system to run for little gain. The cost is no typo correction and no ranking by relevance.

## With another day

1. **Logins with organizations,** so each team sees only its own tickets and the history can be trusted.
2. **Switching AI models from the `/ai` page.** Add other providers, such as Claude or Gemini, and compare their answers, speed and cost on the same ticket. The keys would stay on the server.
3. **A warning when two people edit the same ticket.** Today the last save wins.
4. **Frontend tests** for the main flow.

## Time spent

Around 3 to 4 hours.

## Where I used AI tools

- **Synthetic data:** AI drafted the 20 sample tickets and the text templates behind the 100,000 made-up ones.
- **Coding:** I chose the UI components from 21st Dev Library and made the key decisions like choosing the stack and executing requirements, and used Claude to write the code and tests.
