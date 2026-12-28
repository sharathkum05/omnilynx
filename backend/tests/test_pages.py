import psycopg
import pytest
from psycopg.rows import dict_row

from app import db
from app.db import SORTS
from app.schemas import TicketFilters
from app.seed import seed_if_empty


def pages(client, **params):
    """Follow next_cursor to the end and return each page's tickets."""
    found, cursor = [], None
    while True:
        response = client.get(
            "/api/tickets", params={**params, **({"cursor": cursor} if cursor else {})}
        )
        assert response.status_code == 200, response.text
        found.append(response.json()["tickets"])
        cursor = response.json()["next_cursor"]
        if cursor is None:
            return found


def ids(tickets):
    return [ticket["id"] for ticket in tickets]


@pytest.mark.parametrize("descending", [False, True])
@pytest.mark.parametrize("sort", SORTS)
def test_pages_hold_every_ticket_once_in_order(client, sort, descending):
    seed_if_empty()
    params = {"sort": sort, "descending": descending}
    [everything] = pages(client, limit=100, **params)
    found = pages(client, limit=3, **params)

    assert [len(page) for page in found] == [3] * 6 + [2]
    assert ids(sum(found, [])) == ids(everything)
    assert len(set(ids(everything))) == 20


@pytest.mark.parametrize(
    ("sort", "value"),
    [
        ("key", lambda t: int(t["id"][2:])),
        ("type", lambda t: t["type"]),
        ("subject", lambda t: t["subject"].lower()),
        ("status", lambda t: ["open", "in_progress", "resolved"].index(t["status"])),
        ("priority", lambda t: ["urgent", "high", "medium", "low"].index(t["priority"])),
        ("assignee", lambda t: (t["assignee"] is None, t["assignee"])),
        ("customer", lambda t: t["customer_email"]),
        ("received", lambda t: t["created_at"]),
    ],
)
def test_sort_orders(client, sort, value):
    seed_if_empty()
    [tickets] = pages(client, sort=sort)
    values = [value(ticket) for ticket in tickets]
    assert values == sorted(values)
    [reverse] = pages(client, sort=sort, descending=True)
    assert ids(reverse) == ids(tickets)[::-1]


def test_a_board_column_pages_in_inbox_order(client):
    seed_if_empty()
    [everything] = pages(client)
    found = sum(pages(client, status="open", limit=4), [])
    assert ids(found) == [t["id"] for t in everything if t["status"] == "open"]


def test_changes_between_pages_do_not_repeat_or_skip_tickets(client):
    seed_if_empty()
    [before] = pages(client)
    first = client.get("/api/tickets", params={"limit": 5}).json()

    # One ticket leaves the first page and a new one joins it.
    client.patch(f"/api/tickets/{first['tickets'][0]['id']}", json={"status": "resolved"})
    db.create_ticket("new@acme.com", "Old outage", "Down", "urgent", created_at="2020-01-01T00:00:00Z")

    second = client.get("/api/tickets", params={"limit": 5, "cursor": first["next_cursor"]}).json()
    assert ids(second["tickets"]) == ids(before)[5:10]


@pytest.mark.parametrize("filters", [{}, {"status": "open"}, {"sort": "subject"}])
def test_numbered_pages_match_the_cursor_pages(client, filters):
    seed_if_empty()
    found = pages(client, limit=6, **filters)
    for number, tickets in enumerate(found, start=1):
        response = client.get("/api/tickets", params={"limit": 6, "page": number, **filters})
        assert response.json()["tickets"] == tickets

    past_the_end = {"limit": 6, "page": len(found) + 1, **filters}
    response = client.get("/api/tickets", params=past_the_end)
    assert response.json() == {"tickets": [], "next_cursor": None}


def test_a_page_number_and_a_cursor_cannot_be_combined(client):
    seed_if_empty()
    cursor = client.get("/api/tickets", params={"limit": 5}).json()["next_cursor"]
    response = client.get("/api/tickets", params={"limit": 5, "page": 2, "cursor": cursor})
    assert response.status_code == 422


def test_the_last_full_page_has_no_next_page(client):
    seed_if_empty()
    assert client.get("/api/tickets", params={"limit": 20}).json()["next_cursor"] is None


@pytest.mark.parametrize(
    "cursor",
    ["nonsense", "é", "W10", "WyJpbmJveCIsZmFsc2Vd", "WyJrZXkiLGZhbHNlLCJ4Il0", "bnVsbA"],
)
def test_bad_cursors_are_rejected(client, cursor):
    response = client.get("/api/tickets", params={"sort": "key", "cursor": cursor})
    assert response.status_code == 422
    assert response.json()["error"]["message"]


def test_a_cursor_only_works_for_its_own_order(client):
    seed_if_empty()
    cursor = client.get("/api/tickets", params={"limit": 5}).json()["next_cursor"]
    for other in ({"sort": "key"}, {"descending": True}, {"status": "open"}):
        response = client.get("/api/tickets", params={"cursor": cursor, **other})
        assert response.status_code == 422, other


@pytest.mark.parametrize("params", [{"limit": 0}, {"limit": 101}, {"page": 0}, {"sort": "tags"}])
def test_bad_page_settings_are_rejected(client, params):
    response = client.get("/api/tickets", params=params)
    assert response.status_code == 422
    assert list(response.json()["error"]["fields"]) == list(params)


def test_filters_take_several_values_and_unassigned(client):
    seed_if_empty()
    [everything] = pages(client)
    [found] = pages(client, status=["open", "in_progress"], assignee=["sharath", "unassigned"])
    assert ids(found) == [
        t["id"]
        for t in everything
        if t["status"] != "resolved" and t["assignee"] in ("sharath", None)
    ]
    assert found


@pytest.mark.parametrize(
    ("q", "expected"),
    [
        ("sup-2", ["Two"]),
        ("ANA@", ["One"]),
        ("café", ["One"]),
        ("vi", ["One"]),
        ("[", []),
        ('"', []),
        ("%", []),
        ("\\", []),
        ("\0", ["One", "Two"]),
    ],
)
def test_search_covers_key_customer_and_tags(client, make_ticket, q, expected):
    db.create_ticket("ana@acme.com", "One", "Hello", "low", tags=["vip", "café"])
    make_ticket("Two", "Hello")
    response = client.get("/api/tickets", params={"q": q, "sort": "key"})
    assert [t["subject"] for t in response.json()["tickets"]] == expected


def test_counts_match_the_tickets(client):
    seed_if_empty()
    counts = client.get("/api/tickets/counts").json()
    assert sum(row["count"] for row in counts) == 20
    assert sum(row["count"] for row in counts if row["status"] == "open") == 14

    filters = {"status": "open", "assignee": "unassigned", "q": "a"}
    [found] = pages(client, **filters)
    counts = client.get("/api/tickets/counts", params=filters).json()
    assert sum(row["count"] for row in counts) == len(found) > 0


class Recorder:
    """A connection that keeps the last query it ran."""

    def __init__(self, conn):
        self.conn = conn

    def execute(self, query, params=()):
        self.last = query, params
        return self.conn.execute(query, params)


@pytest.mark.parametrize("sort", SORTS)
def test_every_order_uses_an_index_without_sorting(client, sort):
    seed_if_empty()
    with db.connect() as conn:
        recorder = Recorder(conn)
        token = db._shared.set(recorder)
        try:
            _, cursor = db.list_tickets(sort=sort, limit=2)
            db.list_tickets(sort=sort, limit=2, cursor=cursor)
        finally:
            db._shared.reset(token)
        # With 20 tickets, reading them all is cheapest, so rule that out to
        # see whether the index can do the job.
        conn.execute("SET LOCAL enable_seqscan = off")
        conn.execute("SET LOCAL enable_bitmapscan = off")
        query, params = recorder.last
        rows = psycopg.ClientCursor(conn, row_factory=dict_row).execute(f"EXPLAIN {query}", params)
        plan = "\n".join(row["QUERY PLAN"] for row in rows)
    assert "Sort" not in plan, plan
    index = "tickets_pkey" if sort == "key" else f"tickets_by_{sort}"
    assert f"using {index} on tickets" in plan and "Index Cond" in plan, plan


def test_filters_default_to_everything(client):
    assert db.count_tickets(TicketFilters()) == db.count_tickets() == []
