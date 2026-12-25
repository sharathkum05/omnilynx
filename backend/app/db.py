"""SQLite storage. All SQL lives in this file."""

import json
import os
import re
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

DEFAULT_PATH = Path(__file__).resolve().parent.parent / "tickets.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS tickets (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_email TEXT NOT NULL,
    subject        TEXT NOT NULL,
    body           TEXT NOT NULL,
    created_at     TEXT NOT NULL,
    status         TEXT NOT NULL DEFAULT 'open'
                   CHECK (status IN ('open', 'in_progress', 'resolved')),
    priority       TEXT
                   CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    tags           TEXT NOT NULL DEFAULT '[]'
);
"""

# Unresolved first, then most severe, then the customer who has waited longest.
INBOX_ORDER = """
ORDER BY status = 'resolved',
         CASE priority
             WHEN 'urgent' THEN 0
             WHEN 'high'   THEN 1
             WHEN 'medium' THEN 2
             WHEN 'low'    THEN 3
             ELSE 4
         END,
         created_at,
         id
"""


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    """Open a connection, commit on success and roll back on error."""
    conn = sqlite3.connect(os.environ.get("TICKETS_DB", DEFAULT_PATH))
    conn.row_factory = sqlite3.Row
    try:
        with conn:
            yield conn
    finally:
        conn.close()


def init_db() -> None:
    with connect() as conn:
        conn.executescript(SCHEMA)


def format_id(row_id: int) -> str:
    return f"t_{row_id:03d}"


def parse_id(ticket_id: str) -> int | None:
    """Turn "t_001" into 1. Returns None for anything that isn't a ticket ID."""
    match = re.fullmatch(r"t_([0-9]{3,15})", ticket_id)
    if not match:
        return None
    row_id = int(match[1])
    # Only one spelling per ticket: "t_0001" is not "t_001".
    return row_id if format_id(row_id) == ticket_id else None


def _to_ticket(row: sqlite3.Row) -> dict:
    return {**dict(row), "id": format_id(row["id"]), "tags": json.loads(row["tags"])}


def list_tickets(
    status: str | None = None, priority: str | None = None, q: str | None = None
) -> list[dict]:
    where: list[str] = []
    params: list[str] = []
    if status:
        where.append("status = ?")
        params.append(status)
    if priority:
        where.append("priority = ?")
        params.append(priority)
    if q and q.strip():
        # Escape LIKE wildcards so that searching "50%" finds a literal "50%".
        term = re.sub(r"([\\%_])", r"\\\1", q.strip())
        where.append(r"(subject LIKE ? ESCAPE '\' OR body LIKE ? ESCAPE '\')")
        params += [f"%{term}%"] * 2

    clause = f"WHERE {' AND '.join(where)}" if where else ""
    with connect() as conn:
        rows = conn.execute(f"SELECT * FROM tickets {clause} {INBOX_ORDER}", params)
        return [_to_ticket(row) for row in rows]


def get_ticket(ticket_id: str) -> dict | None:
    with connect() as conn:
        row = conn.execute(
            "SELECT * FROM tickets WHERE id = ?", (parse_id(ticket_id),)
        ).fetchone()
    return _to_ticket(row) if row else None


def create_ticket(
    customer_email: str,
    subject: str,
    body: str,
    priority: str,
    status: str = "open",
    tags: list[str] | None = None,
    created_at: str | None = None,
) -> dict:
    created_at = created_at or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    with connect() as conn:
        row = conn.execute(
            """
            INSERT INTO tickets
                (customer_email, subject, body, created_at, status, priority, tags)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            RETURNING *
            """,
            (customer_email, subject, body, created_at, status, priority, json.dumps(tags or [])),
        ).fetchone()
        return _to_ticket(row)


def update_ticket(ticket_id: str, changes: dict) -> dict | None:
    """Apply a validated subset of status, priority and tags."""
    allowed = {"status", "priority", "tags"}
    if not changes or not changes.keys() <= allowed:
        raise ValueError(f"changes must be a non-empty subset of {sorted(allowed)}")

    values = {**changes}
    if "tags" in values:
        values["tags"] = json.dumps(values["tags"])
    assignments = ", ".join(f"{column} = ?" for column in values)
    with connect() as conn:
        row = conn.execute(
            f"UPDATE tickets SET {assignments} WHERE id = ? RETURNING *",
            (*values.values(), parse_id(ticket_id)),
        ).fetchone()
        return _to_ticket(row) if row else None
