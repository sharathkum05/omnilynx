import os

import psycopg
import pytest
from fastapi.testclient import TestClient

from app import db, main

TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql://localhost/ticket_triage_test"
)


@pytest.fixture(scope="session")
def test_database():
    """A database only for tests. DATABASE_URL is never used, because tests drop tables."""
    with pytest.MonkeyPatch.context() as patch:
        patch.setenv("DATABASE_URL", TEST_DATABASE_URL)
        db.create_database()
    return TEST_DATABASE_URL


@pytest.fixture
def client(test_database, monkeypatch):
    """The real app on new, empty tables, with no LLM key."""
    with psycopg.connect(test_database) as conn:
        conn.execute("DROP TABLE IF EXISTS activity, decisions, settings, tickets")
    monkeypatch.setenv("DATABASE_URL", test_database)
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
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
