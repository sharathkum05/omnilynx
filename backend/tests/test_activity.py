import pytest

from app import db


def activity(client, ticket_id):
    response = client.get(f"/api/tickets/{ticket_id}/activity")
    assert response.status_code == 200, response.text
    return response.json()


def test_assign_and_unassign(client, make_ticket):
    url = f"/api/tickets/{make_ticket()['id']}"
    assert client.patch(url, json={"assignee": "sharath"}).json()["assignee"] == "sharath"
    assert client.patch(url, json={"assignee": None}).json()["assignee"] is None


def test_history_records_who_changed_what(client, make_ticket):
    ticket = make_ticket()
    client.patch(
        f"/api/tickets/{ticket['id']}",
        json={"status": "in_progress", "priority": ticket["priority"], "tags": ["a", "b"]},
        headers={"X-Agent": "boris"},
    )

    *changes, created = activity(client, ticket["id"])
    assert created["kind"] == "created"
    # The priority was sent but didn't change, so it isn't in the history.
    assert {(c["actor"], c["field"], c["old_value"], c["new_value"]) for c in changes} == {
        ("boris", "status", "open", "in_progress"),
        ("boris", "tags", None, "a, b"),
    }


def test_comments_are_listed_newest_first(client, make_ticket):
    ticket, other = make_ticket(), make_ticket()
    for body in ("First", " Second "):
        response = client.post(
            f"/api/tickets/{ticket['id']}/comments",
            json={"body": body},
            headers={"X-Agent": "sharath"},
        )
        assert response.status_code == 201

    comments = [entry for entry in activity(client, ticket["id"]) if entry["kind"] == "comment"]
    assert [(c["actor"], c["body"]) for c in comments] == [("sharath", "Second"), ("sharath", "First")]
    assert [entry["kind"] for entry in activity(client, other["id"])] == ["created"]
    assert len(client.get("/api/activity", params={"limit": 3}).json()) == 3


@pytest.mark.parametrize(
    ("body", "agent", "field"), [(" ", "sharath", "body"), ("Hello", "nobody", "X-Agent")]
)
def test_comment_rejects_bad_input(client, make_ticket, body, agent, field):
    url = f"/api/tickets/{make_ticket()['id']}/comments"
    response = client.post(url, json={"body": body}, headers={"X-Agent": agent})
    assert response.status_code == 422
    assert list(response.json()["error"]["fields"]) == [field]


def test_activity_of_an_unknown_ticket_is_404(client):
    assert client.get("/api/tickets/t_999/activity").status_code == 404
    assert client.post("/api/tickets/t_999/comments", json={"body": "Hi"}).status_code == 404
