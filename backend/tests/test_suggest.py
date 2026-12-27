"""These run the real Anthropic SDK against a small local server."""

import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from app import suggest


@pytest.fixture
def llm(client, monkeypatch):
    """A stand-in for the Anthropic API. Tests set `text`, `status` or `delay`."""

    class Handler(BaseHTTPRequestHandler):
        text = ""
        status = 200
        delay = 0.0
        calls = 0

        def do_POST(self):
            Handler.calls += 1
            self.rfile.read(int(self.headers["Content-Length"]))
            time.sleep(Handler.delay)
            payload = json.dumps(
                {
                    "id": "msg_1",
                    "type": "message",
                    "role": "assistant",
                    "model": "test",
                    "content": [{"type": "text", "text": Handler.text}],
                    "stop_reason": "end_turn",
                    "stop_sequence": None,
                    "usage": {"input_tokens": 1, "output_tokens": 1},
                }
            ).encode()
            try:
                self.send_response(Handler.status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
            except OSError:
                pass  # the client gave up waiting, as the timeout test intends

        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    monkeypatch.setenv("ANTHROPIC_BASE_URL", f"http://127.0.0.1:{server.server_port}")
    monkeypatch.setenv("NO_PROXY", "127.0.0.1")
    yield Handler
    server.shutdown()
    server.server_close()


def get_suggestion(client, ticket):
    response = client.post(f"/api/tickets/{ticket['id']}/suggest")
    assert response.status_code == 200, response.text
    return response.json()


RULES_ANSWER = {"priority": "high", "tags": ["billing"], "source": "rules"}


def test_uses_llm_answer_and_saves_nothing(client, make_ticket, llm):
    ticket = make_ticket("Charged twice", "Please refund me")
    llm.text = json.dumps({"priority": "medium", "tags": ["Refund", "billing", "card", "extra"]})

    assert get_suggestion(client, ticket) == {
        "priority": "medium",
        "tags": ["refund", "billing", "card"],
        "source": "llm",
    }
    assert client.get(f"/api/tickets/{ticket['id']}").json() == ticket


def test_falls_back_without_an_api_key(client, make_ticket):
    assert get_suggestion(client, make_ticket("Charged twice", "Please help")) == RULES_ANSWER


@pytest.mark.parametrize(
    "failure",
    [
        {"status": 500},
        {"text": "not json"},
        {"text": json.dumps({"priority": "critical", "tags": []})},
        {"text": json.dumps({"priority": "low", "tags": ["x" * 31]})},
    ],
    ids=["server error", "not json", "invalid priority", "invalid tag"],
)
def test_falls_back_when_the_llm_fails(client, make_ticket, llm, failure):
    for name, value in failure.items():
        setattr(llm, name, value)

    assert get_suggestion(client, make_ticket("Charged twice", "Please help")) == RULES_ANSWER
    assert llm.calls == 1


def test_falls_back_when_the_llm_is_too_slow(client, make_ticket, llm, monkeypatch):
    monkeypatch.setattr(suggest, "TIMEOUT_SECONDS", 0.1)
    llm.delay = 1.0
    llm.text = json.dumps({"priority": "low", "tags": []})

    started = time.monotonic()
    assert get_suggestion(client, make_ticket("Charged twice", "Please help")) == RULES_ANSWER
    assert time.monotonic() - started < 0.9
    assert llm.calls == 1


def test_unknown_ticket_is_404(client):
    assert client.post("/api/tickets/t_999/suggest").status_code == 404
