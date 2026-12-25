import pytest
from fastapi.testclient import TestClient

from app import main


@pytest.fixture
def client(tmp_path, monkeypatch):
    """The real app on a new, empty database, with no LLM key."""
    monkeypatch.setenv("TICKETS_DB", str(tmp_path / "test.db"))
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.setattr(main, "seed_if_empty", lambda: None)
    with TestClient(main.app) as test_client:
        yield test_client


@pytest.fixture
def make_ticket(client):
    def make(subject="Change of address", body="We moved offices", **changes):
        response = client.post(
            "/api/tickets",
            json={"customer_email": "jane@acme.com", "subject": subject, "body": body},
        )
        assert response.status_code == 201, response.text
        ticket = response.json()
        if changes:
            response = client.patch(f"/api/tickets/{ticket['id']}", json=changes)
            assert response.status_code == 200, response.text
            ticket = response.json()
        return ticket

    return make
