import os

import psycopg
import pytest
from fastapi.testclient import TestClient

from app import main


@pytest.fixture
def client(tmp_path, monkeypatch):
    """The real app on a new, empty database, with no LLM key.

    Set TEST_DATABASE_URL to run on Postgres. Its ticket tables are dropped each time.
    """
    if url := os.environ.get("TEST_DATABASE_URL"):
        with psycopg.connect(url) as conn:
            conn.execute("DROP TABLE IF EXISTS activity, tickets")
        monkeypatch.delenv("TICKETS_DB", raising=False)
        monkeypatch.setenv("DATABASE_URL", url)
    else:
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
