"""Fill the separate database behind /100k with made-up tickets.

    python -m app.bulk 100000

Its name is the normal database's with _100k at the end, so your own tickets
are left alone.
"""

import json
import random
import sys
from datetime import datetime, timedelta, timezone

from dotenv import load_dotenv

from . import db
from .agents import AGENT_IDS
from .priority import assign_priority, assign_type, match_tags
from .seed import seed_if_empty

BATCH = 1000
# Fixed, like the seed below, so every run makes the same tickets.
NEWEST = datetime(2026, 12, 24, tzinfo=timezone.utc)
DAYS = 730
STATUSES = ["open", "in_progress", "resolved"]

FIRST_NAMES = "ana ben carla david emma farid gita hugo ivy jonas kira liam mona nils oscar paula quinn rosa samir tara uma viktor wendy xavier yara zane".split()
COMPANIES = "acme brightloop northpeak papertrail fieldnote lumenlabs castlebank studioseven openfarm velocity bluebird kitsune quarry sunfield atelier stackwell fjordtech pixelpush greenroof tidewater".split()
AREAS = ["dashboard", "reports page", "mobile app", "calendar", "project board", "admin page", "search", "file library"]
FILES = ["CSV", "PDF", "Excel", "JSON"]
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

TEMPLATES = [
    ("Outage on the {area}", "Nobody in our team of {n} can open the {area} since this morning."),
    ("Can't log in to the {area}", "I reset my password and still can't get in. There are {n} of us waiting."),
    ("Charged twice for {month}", "My card shows two payments of ${n} for {month}. Please refund one."),
    ("{file} export is broken", "Exporting {n} rows from the {area} gives an empty {file} file."),
    ("The {area} crashes on large projects", "It closes as soon as a project has more than {n} items."),
    ("The {area} is slow", "It takes about {n} seconds to load since the last update."),
    ("Invoice for {month}", "Please send a copy of our {month} invoice to our accountant."),
    ("Change the number of seats to {n}", "Please update our plan before the {month} renewal."),
    ("Question about the {area}", "Who in our company can see the {area}? We have {n} guests."),
    ("Move our account to annual billing", "We would like to switch from {month}. We are {n} people."),
    ("How do I share the {area}?", "I would like to share it with {n} people outside our company."),
    ("Feature request: {file} export for the {area}", "We copy {n} rows by hand every week."),
    ("Typo on the {area}", "The heading is misspelled. I noticed it in {month}."),
    ("Feedback on the new {area}", "It is clearer than before. {n} of us use it every day."),
]


def _ticket(rng: random.Random) -> tuple:
    subject, body = rng.choice(TEMPLATES)
    words = {
        "area": rng.choice(AREAS),
        "file": rng.choice(FILES),
        "month": rng.choice(MONTHS),
        "n": rng.randint(2, 400),
    }
    subject, body = subject.format(**words), body.format(**words)
    minutes = rng.randrange(DAYS * 24 * 60)
    recent = minutes < 30 * 24 * 60
    status = rng.choices(STATUSES, (50, 20, 30) if recent else (4, 2, 94))[0]
    assignee = None if status == "open" and rng.random() < 0.4 else rng.choice(sorted(AGENT_IDS))
    return (
        f"{rng.choice(FIRST_NAMES)}@{rng.choice(COMPANIES)}.example.com",
        subject,
        body,
        (NEWEST - timedelta(minutes=minutes)).strftime("%Y-%m-%dT%H:%M:%SZ"),
        status,
        assign_priority(subject, body),
        json.dumps(match_tags(subject, body)),
        assign_type(subject, body),
        assignee,
    )


def fill(count: int) -> int:
    """Add tickets until there are `count`. Returns how many were added."""
    rng = random.Random(1)
    with db.startup():
        seed_if_empty()
        with db.connect() as conn:
            have = conn.execute("SELECT count(*) AS n FROM tickets").fetchone()["n"]
            missing = max(0, count - have)
            for start in range(0, missing, BATCH):
                rows = [_ticket(rng) for _ in range(min(BATCH, missing - start))]
                marks = ", ".join(["%s"] * len(rows[0]))
                conn.execute(
                    "INSERT INTO tickets (customer_email, subject, body, created_at, status, "
                    "priority, tags, type, assignee) VALUES "
                    + ", ".join([f"({marks})"] * len(rows)),
                    [value for row in rows for value in row],
                )
            conn.execute(
                "INSERT INTO activity (ticket_id, kind, created_at) "
                "SELECT id, 'created', created_at FROM tickets "
                "WHERE id NOT IN (SELECT ticket_id FROM activity WHERE kind = 'created')"
            )
    if missing:
        db.tidy()
    return missing


if __name__ == "__main__":
    if len(sys.argv) != 2 or not sys.argv[1].isdecimal():
        sys.exit("Say how many tickets the database should have, such as: python -m app.bulk 100000")
    load_dotenv(db.ENV_FILE)
    try:
        with db.large_database():
            db.create_database()
            print(f"Added {fill(int(sys.argv[1])):,} tickets for /100k.")
    except db.LargeDatabaseError as error:
        sys.exit(f"Can't reach Postgres. Start it with: docker compose up -d --wait\n\n{error.__cause__}")
