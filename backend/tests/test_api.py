import pytest

from app import db
from app.seed import SEED_TICKETS, seed_if_empty


def subjects(client, **params):
    response = client.get("/api/tickets", params=params)
    assert response.status_code == 200, response.text
    return [ticket["subject"] for ticket in response.json()["tickets"]]


def test_create_assigns_priority_and_defaults(client):
    response = client.post(
        "/api/tickets",
        json={"customer_email": "jane@acme.com", "subject": " Outage ", "body": "All down"},
    )
    assert response.status_code == 201
    ticket = response.json()
    assert ticket.pop("created_at").endswith("Z")
    assert ticket == {
        "id": "t_001",
        "customer_email": "jane@acme.com",
        "subject": "Outage",
        "body": "All down",
        "status": "open",
        "priority": "urgent",
        "priority_source": "rules",
        "type": "incident",
        "assignee": None,
        "tags": ["outage"],
    }


def test_filters_combine(client, make_ticket):
    make_ticket("Outage in Paris")
    make_ticket("Outage in Rome", status="resolved")
    make_ticket("Paris office address")

    assert subjects(client, status="open", priority="urgent", q="paris") == ["Outage in Paris"]


def test_search_covers_subject_and_body_and_treats_wildcards_literally(client, make_ticket):
    make_ticket("Discount", "I was promised 50% off")
    make_ticket("50% coupon", "Where do I enter it")
    make_ticket("Order 500", "Where is it")

    assert sorted(subjects(client, q="50%")) == ["50% coupon", "Discount"]


def test_inbox_order(client, make_ticket):
    make_ticket("Resolved", priority="high", status="resolved")
    make_ticket("Low", priority="low")
    make_ticket("High, waited longest", priority="high")
    make_ticket("High, newer", priority="high")
    make_ticket("Urgent", priority="urgent")

    assert subjects(client) == ["Urgent", "High, waited longest", "High, newer", "Low", "Resolved"]


def test_update_changes_only_the_fields_sent(client, make_ticket):
    ticket = make_ticket(priority="high", tags=["VIP", "vip ", "billing"])
    assert ticket["tags"] == ["vip", "billing"]

    response = client.patch(f"/api/tickets/{ticket['id']}", json={"status": "in_progress"})

    assert response.json() == {**ticket, "status": "in_progress"}
    assert client.get("/api/tickets").json()["tickets"] == [response.json()]
    assert client.get(f"/api/tickets/{ticket['id']}").json() == response.json()


@pytest.mark.parametrize(
    ("changes", "field"),
    [
        ({"subject": "   "}, "subject"),
        ({"body": ""}, "body"),
        ({"subject": "null \0 character"}, "subject"),  # Postgres can't store it
        ({"customer_email": "not-an-email"}, "customer_email"),
        ({"priority": "low"}, "priority"),  # set by the server, not the caller
    ],
)
def test_create_rejects_bad_input(client, changes, field):
    valid = {"customer_email": "jane@acme.com", "subject": "Hi", "body": "Hello"}
    response = client.post("/api/tickets", json={**valid, **changes})

    assert response.status_code == 422
    assert list(response.json()["error"]["fields"]) == [field]
    assert client.get("/api/tickets").json() == {"tickets": [], "next_cursor": None}


@pytest.mark.parametrize(
    ("changes", "field"),
    [
        ({"status": "closed"}, "status"),
        ({"status": None}, "status"),
        ({"priority": "critical"}, "priority"),
        ({"subject": "null \0 character"}, "subject"),
        ({"tags": [""]}, "tags"),
        ({"type": "bug"}, "type"),
        ({"subject": " "}, "subject"),
        ({"assignee": "nobody"}, "assignee"),
    ],
)
def test_update_rejects_bad_input(client, make_ticket, changes, field):
    ticket = make_ticket()
    response = client.patch(f"/api/tickets/{ticket['id']}", json=changes)

    assert response.status_code == 422
    assert list(response.json()["error"]["fields"]) == [field]
    assert client.get("/api/tickets").json()["tickets"] == [ticket]


def test_errors_without_a_field_have_a_message(client, make_ticket):
    ticket = make_ticket()
    response = client.patch(f"/api/tickets/{ticket['id']}", json={})
    assert response.status_code == 422
    assert "at least one" in response.json()["error"]["message"]


def test_invalid_filter_is_an_error_not_an_empty_list(client):
    response = client.get("/api/tickets", params={"status": "closed"})
    assert response.status_code == 422
    assert "status" in response.json()["error"]["fields"]


@pytest.mark.parametrize("ticket_id", ["t_999", "t_0001", "nonsense"])
def test_unknown_ticket_is_404(client, make_ticket, ticket_id):
    make_ticket()
    assert client.get(f"/api/tickets/{ticket_id}").status_code == 404
    response = client.patch(f"/api/tickets/{ticket_id}", json={"status": "open"})
    assert response.status_code == 404
    assert response.json()["error"]["message"] == "Ticket not found"


def test_seed_runs_once(client):
    seed_if_empty()
    seed_if_empty()
    assert len(db.list_tickets()[0]) == len(SEED_TICKETS) == 20


def test_older_databases_learn_the_urgent_level(client, make_ticket):
    make_ticket("High", priority="high")
    make_ticket("Low", priority="low")
    with db.connect() as conn:
        conn.execute(
            "ALTER TABLE tickets DROP CONSTRAINT tickets_priority_check, "
            "ADD CONSTRAINT tickets_priority_check CHECK (priority IN ('low', 'medium', 'high')), "
            "DROP COLUMN priority_rank"
        )
        conn.execute(
            "ALTER TABLE tickets ADD COLUMN priority_rank INTEGER GENERATED ALWAYS AS "
            "(CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END) STORED"
        )
    db.init_db()

    make_ticket("Urgent", priority="urgent")
    assert subjects(client) == ["Urgent", "High", "Low"]
    with db.connect() as conn:
        rows = conn.execute("SELECT indexname FROM pg_indexes WHERE tablename = 'tickets'")
        assert set(db.INDEXES) <= {row["indexname"] for row in rows}
