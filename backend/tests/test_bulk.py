from app import bulk, db


def test_fill_tops_up_to_the_count(client):
    assert bulk.fill(1500) == 1480  # the 20 sample tickets count too
    assert bulk.fill(1500) == 0
    assert sum(row["count"] for row in db.count_tickets()) == 1500

    [ticket], cursor = db.list_tickets(sort="key", descending=True, limit=1)
    assert ticket["id"] == "t_1500" and cursor
    assert [entry["kind"] for entry in db.list_activity("t_1500")] == ["created"]
