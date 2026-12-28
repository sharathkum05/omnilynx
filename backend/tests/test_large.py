import pytest

from app import bulk, db


@pytest.fixture
def large(client):
    """60 tickets in the second database, and none in the normal one."""
    with db.large_database():
        db.create_database()
        with db.connect() as conn:
            conn.execute("DROP TABLE IF EXISTS activity, decisions, settings, tickets")
        bulk.fill(60)
    return client


def test_the_large_tickets_come_a_page_at_a_time_newest_first(large):
    params = {"sort": "received", "descending": True, "limit": 25}
    pages = [
        large.get("/api/100k/tickets", params={**params, "page": page}).json()["tickets"]
        for page in (1, 2, 3)
    ]
    assert [len(page) for page in pages] == [25, 25, 10]
    received = [ticket["created_at"] for page in pages for ticket in page]
    assert received == sorted(received, reverse=True)
    assert len({ticket["id"] for page in pages for ticket in page}) == 60


def test_filling_leaves_the_tickets_tidied(large):
    with db.large_database(), db.connect() as conn:
        row = conn.execute(
            "SELECT relpages, relallvisible FROM pg_class WHERE oid = 'tickets'::regclass"
        ).fetchone()
    assert row["relpages"] == row["relallvisible"] > 0


def test_the_two_databases_stay_apart(large, make_ticket):
    make_ticket("Only in the normal one")

    assert len(large.get("/api/tickets").json()["tickets"]) == 1
    counts = large.get("/api/100k/tickets/counts").json()
    assert sum(row["count"] for row in counts) == 60
    found = large.get("/api/100k/tickets", params={"q": "Only in the normal one"}).json()
    assert found["tickets"] == []

    assert large.get("/api/tickets/t_050").status_code == 404
    assert large.get("/api/100k/tickets/t_050").json()["id"] == "t_050"
    [entry] = large.get("/api/100k/tickets/t_050/activity").json()
    assert entry["kind"] == "created"
    assert large.get("/api/100k/tickets/t_999").status_code == 404


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("POST", "/api/100k/tickets"),
        ("PATCH", "/api/100k/tickets/t_001"),
        ("POST", "/api/100k/tickets/t_001/comments"),
        ("POST", "/api/100k/tickets/t_001/suggest"),
    ],
)
def test_the_large_tickets_cannot_be_changed(client, method, path):
    assert client.request(method, path, json={}).status_code in (404, 405)


def test_a_missing_large_database_only_affects_its_own_page(client, monkeypatch):
    monkeypatch.setattr(db, "LARGE_SUFFIX", "_missing")

    response = client.get("/api/100k/tickets")
    assert response.status_code == 503
    assert "make 100k" in response.json()["error"]["message"]
    assert client.get("/api/tickets").status_code == 200
