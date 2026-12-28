"""These run the real OpenAI library against a small local server."""

import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from app import db, suggest
from app.priority import RULE_SUMMARY, assign_priority

NEW_TICKET = {
    "customer_email": "jane@acme.com",
    "subject": "Charged twice",
    "body": "Please help",
}


@pytest.fixture
def llm(client, monkeypatch):
    """A stand-in for the OpenAI API. Tests set the values below."""

    class Handler(BaseHTTPRequestHandler):
        text = json.dumps({"priority": "low", "tags": ["from-llm"]})
        status = 200
        delay = 0.0
        usage = {
            "input_tokens": 300,
            "input_tokens_details": {"cached_tokens": 0, "cache_write_tokens": 0},
            "output_tokens": 20,
            "output_tokens_details": {"reasoning_tokens": 0},
            "total_tokens": 320,
        }
        drip = False  # send spaces while "thinking", so the connection looks alive
        requests = []

        def do_POST(self):
            Handler.requests.append(
                json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            )
            content = {"type": "output_text", "text": Handler.text, "annotations": []}
            payload = json.dumps(
                {
                    "id": "resp_1",
                    "object": "response",
                    "created_at": 0,
                    "status": "completed",
                    "model": "test",
                    "output": [
                        {
                            "id": "msg_1",
                            "type": "message",
                            "role": "assistant",
                            "status": "completed",
                            "content": [content],
                        }
                    ],
                    "parallel_tool_calls": True,
                    "tool_choice": "auto",
                    "tools": [],
                    "usage": Handler.usage,
                }
                if Handler.status == 200
                else {"error": {"message": "Failed", "type": "test", "code": None}}
            ).encode()
            try:
                if not Handler.drip:
                    time.sleep(Handler.delay)
                self.send_response(Handler.status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(payload) + 20 * Handler.drip))
                self.end_headers()
                for _ in range(20 * Handler.drip):
                    self.wfile.write(b" ")
                    self.wfile.flush()
                    time.sleep(Handler.delay / 20)
                self.wfile.write(payload)
            except OSError:
                pass  # the client gave up waiting, as the timeout tests intend

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    monkeypatch.setenv("OPENAI_API_KEY", "test-key")
    monkeypatch.setenv("OPENAI_BASE_URL", f"http://127.0.0.1:{server.server_port}/v1")
    monkeypatch.setenv("NO_PROXY", "127.0.0.1")
    yield Handler
    server.shutdown()
    server.server_close()


def create(client, **changes):
    response = client.post("/api/tickets", json={**NEW_TICKET, **changes})
    assert response.status_code == 201, response.text
    return response.json()


def last_decision(client):
    return client.get("/api/ai/decisions").json()[0]


def test_the_llm_sets_the_priority_and_tags_of_a_new_ticket(client, llm):
    llm.text = json.dumps({"priority": "medium", "tags": ["Refund", "billing", "Late fee", "extra"]})
    ticket = create(client)

    # The rules would have said high.
    assert (ticket["priority"], ticket["tags"]) == ("medium", ["refund", "billing", "late-fee"])
    assert client.get(f"/api/tickets/{ticket['id']}").json() == ticket
    decision = last_decision(client)
    assert decision.pop("duration_ms") >= 0
    assert decision == {
        "ticket_id": ticket["id"],
        "subject": "Charged twice",
        "created_at": ticket["created_at"],
        "source": "llm",
        "priority": "medium",
        "tags": ["refund", "billing", "late-fee"],
        "fallback_reason": None,
        "cost_usd": 0.00004,
    }


@pytest.mark.parametrize(
    ("cached", "written", "cost"),
    [
        (0, 0, 0.00021),  # 2,000 x $0.10 + 20 x $0.50, per million
        (1500, 0, 0.000075),  # 500 x $0.10 + 1,500 x $0.01 + 20 x $0.50
        (0, 1500, 0.0002475),  # 500 x $0.10 + 1,500 x $0.125 + 20 x $0.50
    ],
)
def test_the_cost_counts_cached_tokens_at_their_own_price(client, llm, cached, written, cost):
    llm.usage = {
        **llm.usage,
        "input_tokens": 2000,
        "input_tokens_details": {"cached_tokens": cached, "cache_write_tokens": written},
    }
    create(client)
    assert last_decision(client)["cost_usd"] == cost


def test_an_answer_without_token_counts_is_still_used(client, llm):
    llm.usage = None
    assert create(client)["priority"] == "low"
    assert last_decision(client)["cost_usd"] is None


def test_older_tickets_learn_what_set_their_priority(client, llm):
    untouched, changed = create(client)["id"], create(client)["id"]
    client.patch(f"/api/tickets/{changed}", json={"priority": "high"})
    llm.status = 500
    from_rules = create(client)["id"]
    with db.connect() as conn:
        conn.execute("ALTER TABLE tickets DROP COLUMN priority_source")
    db.init_db()
    db.create_ticket("jane@acme.com", "Sample", "Loaded without a decision", "low")

    tickets = client.get("/api/tickets").json()["tickets"]
    sources = {ticket["id"]: ticket["priority_source"] for ticket in tickets}
    assert sources == {untouched: "llm", changed: None, from_rules: "rules", "t_004": None}


def test_costs_can_be_saved_in_an_older_database(client, llm):
    with db.connect() as conn:
        conn.execute("ALTER TABLE decisions DROP COLUMN cost_usd")
        conn.execute(
            "INSERT INTO tickets (customer_email, subject, body, created_at) "
            "VALUES ('jane@acme.com', 'Old', 'Old', '2026-12-01T00:00:00Z')"
        )
        conn.execute(
            "INSERT INTO decisions (ticket_id, created_at, source, priority, tags) "
            "VALUES (1, '2026-12-01T00:00:00Z', 'llm', 'low', '[]')"
        )
    db.init_db()

    create(client)
    costs = [decision["cost_usd"] for decision in client.get("/api/ai/decisions").json()]
    assert costs == [0.00004, None]


def test_a_ticket_says_what_set_its_priority_until_a_person_changes_it(client, llm):
    ticket = create(client)
    url = f"/api/tickets/{ticket['id']}"
    assert (ticket["priority"], ticket["priority_source"]) == ("low", "llm")

    # Picking the same priority, or changing something else, isn't a new choice.
    assert client.patch(url, json={"priority": "low"}).json()["priority_source"] == "llm"
    assert client.patch(url, json={"status": "resolved"}).json()["priority_source"] == "llm"

    assert client.patch(url, json={"priority": "high"}).json()["priority_source"] is None
    assert client.patch(url, json={"priority": "low"}).json()["priority_source"] is None
    assert client.get("/api/tickets").json()["tickets"][0]["priority_source"] is None


def test_what_is_sent_to_openai(client, llm):
    create(client)
    [request] = llm.requests

    assert request["model"] == suggest.MODEL
    assert request["instructions"] == f"{suggest.DEFAULT_PROMPT}\n\n{suggest.FIXED_PROMPT}"
    assert "Charged twice" in request["input"] and "Please help" in request["input"]
    assert "jane@acme.com" not in json.dumps(request)
    assert request["store"] is False
    schema = request["text"]["format"]
    assert schema["strict"] is True
    assert schema["schema"]["properties"]["priority"]["enum"] == ["low", "medium", "high", "urgent"]


def test_the_rules_decide_without_an_api_key(client):
    ticket = create(client)

    assert (ticket["priority"], ticket["tags"]) == ("urgent", ["billing"])
    decision = last_decision(client)
    assert decision["source"] == "rules"
    assert decision["fallback_reason"] == "No API key is set"
    assert decision["duration_ms"] is None
    assert decision["cost_usd"] is None


@pytest.mark.parametrize(
    ("failure", "reason"),
    [
        ({"status": 500}, "OpenAI returned an error (500)"),
        ({"status": 401}, "OpenAI rejected the API key"),
        ({"status": 404}, f"This API key can't use {suggest.MODEL}"),
        (
            {"status": 429},
            "OpenAI's usage limit was reached, or the account has no credit",
        ),
        ({"text": "not json"}, "The answer wasn't valid"),
        ({"text": '{"priority": "critical", "tags": []}'}, "The answer wasn't valid"),
        ({"text": '{"priority": "HIGH", "tags": []}'}, "The answer wasn't valid"),
        ({"text": json.dumps({"priority": "low", "tags": ["x" * 31]})}, "The answer wasn't valid"),
    ],
)
def test_the_rules_decide_when_the_llm_fails(client, llm, failure, reason):
    for name, value in failure.items():
        setattr(llm, name, value)
    ticket = create(client)

    assert (ticket["priority"], ticket["tags"]) == ("urgent", ["billing"])
    assert last_decision(client)["fallback_reason"] == reason
    assert len(llm.requests) == 1


def test_the_rules_decide_when_openai_cannot_be_reached(client, llm, monkeypatch):
    monkeypatch.setenv("OPENAI_BASE_URL", "http://127.0.0.1:9/v1")

    assert create(client)["priority"] == "urgent"
    assert last_decision(client)["fallback_reason"] == "Couldn't reach OpenAI"


@pytest.mark.parametrize("drip", [False, True], ids=["silent", "sending slowly"])
def test_the_time_limit_covers_the_whole_call(client, llm, monkeypatch, drip):
    monkeypatch.setattr(suggest, "TIMEOUT_SECONDS", 0.3)
    llm.delay = 2.0
    llm.drip = drip

    started = time.monotonic()
    ticket = create(client)
    assert time.monotonic() - started < 1.5
    assert (ticket["priority"], ticket["tags"]) == ("urgent", ["billing"])
    assert last_decision(client)["fallback_reason"] == "No answer within 0.3 seconds"
    assert len(llm.requests) == 1


def test_the_suggest_button_saves_nothing(client, make_ticket, llm):
    ticket = make_ticket()
    llm.text = json.dumps({"priority": "high", "tags": ["moving"]})

    suggestion = client.post(f"/api/tickets/{ticket['id']}/suggest").json()
    assert (suggestion["priority"], suggestion["tags"]) == ("high", ["moving"])
    assert suggestion["source"] == "llm"
    assert client.get(f"/api/tickets/{ticket['id']}").json() == ticket
    assert client.post("/api/tickets/t_999/suggest").status_code == 404


def test_an_edited_prompt_is_used_for_the_next_ticket(client, llm):
    saved = client.put("/api/ai/prompt", json={"prompt": " Everything is low. "}).json()
    assert saved["prompt"] == "Everything is low."

    create(client)
    # The fixed part is still there.
    assert llm.requests[-1]["instructions"] == f"Everything is low.\n\n{suggest.FIXED_PROMPT}"


def test_saving_the_default_prompt_resets_it(client, monkeypatch):
    client.put("/api/ai/prompt", json={"prompt": "Something else"})
    client.put("/api/ai/prompt", json={"prompt": suggest.DEFAULT_PROMPT})
    monkeypatch.setattr(suggest, "DEFAULT_PROMPT", "A better default")

    assert client.get("/api/ai").json()["prompt"] == "A better default"


@pytest.mark.parametrize("prompt", ["", "   ", "x" * 4001])
def test_an_invalid_prompt_is_rejected(client, prompt):
    response = client.put("/api/ai/prompt", json={"prompt": prompt})
    assert response.status_code == 422
    assert "prompt" in response.json()["error"]["fields"]


def test_the_settings_never_include_the_key(client, llm):
    response = client.get("/api/ai")
    assert response.json()["has_key"] is True
    assert "test-key" not in response.text


def test_trying_a_prompt_compares_both_and_saves_nothing(client, llm):
    before = client.get("/api/ai").json()
    test = {"subject": "Charged twice", "body": "Please help", "prompt": "A draft"}
    result = client.post("/api/ai/test", json=test).json()

    assert (result["llm"]["priority"], result["rules"]["priority"]) == ("low", "urgent")
    assert llm.requests[-1]["instructions"].startswith("A draft\n\n")
    assert client.get("/api/ai").json() == before
    assert client.get("/api/tickets").json()["tickets"] == []
    assert client.get("/api/ai/decisions").json() == []


def test_trying_a_prompt_says_why_the_llm_did_not_answer(client):
    test = {"subject": "Charged twice", "body": "Please help", "prompt": "A draft"}
    result = client.post("/api/ai/test", json=test).json()

    assert result["llm"] is None
    assert result["fallback_reason"] == "No API key is set"
    assert result["rules"]["priority"] == "urgent"


@pytest.mark.parametrize(
    ("priority", "example"),
    [(rule["priority"], example) for rule in RULE_SUMMARY for example in rule["examples"]],
)
def test_the_rules_shown_on_the_ai_page_are_true(priority, example):
    assert assign_priority(example, "") == priority
