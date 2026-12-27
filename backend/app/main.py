from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException, Query
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import db
from .agents import AGENTS
from .priority import assign_priority, assign_type
from .schemas import (
    Activity,
    Agent,
    AgentId,
    CommentCreate,
    Suggestion,
    Ticket,
    TicketCount,
    TicketCreate,
    TicketFilters,
    TicketPage,
    TicketQuery,
    TicketUpdate,
)
from .seed import seed_if_empty
from .suggest import suggest

ROOT = Path(__file__).resolve().parents[2]
FRONTEND_DIST = ROOT / "frontend" / "dist"

load_dotenv(ROOT / ".env")


@asynccontextmanager
async def lifespan(_: FastAPI):
    with db.startup():
        seed_if_empty()
    yield


app = FastAPI(title="Ticket triage", lifespan=lifespan)


# Who is making the change, for the history. See agents.py: this is not a login.
Actor = Annotated[AgentId | None, Header(alias="X-Agent")]


# Every error has the same shape: {"error": {"message": ..., "fields": {...}}}


@app.exception_handler(RequestValidationError)
async def validation_error(_, exc: RequestValidationError) -> JSONResponse:
    fields: dict[str, str] = {}
    general: list[str] = []
    for error in exc.errors():
        message = error["msg"].removeprefix("Value error, ")
        message = message[:1].upper() + message[1:]
        # loc is ("body", "subject") or ("query", "status"); it has no field
        # name when the whole body is wrong, and a number for malformed JSON.
        name = error["loc"][1] if len(error["loc"]) > 1 else None
        if isinstance(name, str):
            fields.setdefault(name, message)
        else:
            general.append(message)
    message = general[0] if general else "Please check the highlighted fields"
    return JSONResponse({"error": {"message": message, "fields": fields}}, status_code=422)


@app.exception_handler(StarletteHTTPException)
async def http_error(_, exc: StarletteHTTPException) -> JSONResponse:
    return JSONResponse(
        {"error": {"message": exc.detail, "fields": {}}},
        status_code=exc.status_code,
        headers=exc.headers,
    )


def _found(ticket: dict | None) -> dict:
    if ticket is None:
        raise HTTPException(404, "Ticket not found")
    return ticket


@app.get("/api/tickets", response_model=TicketPage)
def list_tickets(query: Annotated[TicketQuery, Query()]):
    if query.cursor and query.page > 1:
        raise HTTPException(422, "Use a page number or a cursor, not both.")
    try:
        tickets, next_cursor = db.list_tickets(
            query, query.sort, query.descending, query.limit, query.cursor, query.page
        )
    except db.InvalidCursor:
        raise HTTPException(422, "This page link isn't valid. Load the list again.") from None
    return {"tickets": tickets, "next_cursor": next_cursor}


@app.get("/api/tickets/counts", response_model=list[TicketCount])
def count_tickets(filters: Annotated[TicketFilters, Query()]):
    """One row per combination, so the caller can total them any way it needs."""
    return db.count_tickets(filters)


@app.get("/api/tickets/{ticket_id}", response_model=Ticket)
def get_ticket(ticket_id: str):
    return _found(db.get_ticket(ticket_id))


@app.post("/api/tickets", response_model=Ticket, status_code=201)
def create_ticket(data: TicketCreate):
    return db.create_ticket(
        **data.model_dump(),
        priority=assign_priority(data.subject, data.body),
        type=assign_type(data.subject, data.body),
    )


@app.patch("/api/tickets/{ticket_id}", response_model=Ticket)
def update_ticket(ticket_id: str, data: TicketUpdate, actor: Actor = None):
    return _found(db.update_ticket(ticket_id, data.model_dump(exclude_unset=True), actor))


@app.get("/api/tickets/{ticket_id}/activity", response_model=list[Activity])
def ticket_activity(ticket_id: str):
    _found(db.get_ticket(ticket_id))
    return db.list_activity(ticket_id)


@app.post("/api/tickets/{ticket_id}/comments", response_model=Activity, status_code=201)
def add_comment(ticket_id: str, data: CommentCreate, actor: Actor = None):
    return _found(db.add_comment(ticket_id, data.body, actor))


@app.get("/api/activity", response_model=list[Activity])
def recent_activity(limit: Annotated[int, Query(ge=1, le=100)] = 20):
    return db.list_activity(limit=limit)


@app.get("/api/agents", response_model=list[Agent])
def list_agents():
    return AGENTS


@app.post("/api/tickets/{ticket_id}/suggest", response_model=Suggestion)
def suggest_triage(ticket_id: str):
    """Return a suggestion only. The agent applies it with a normal update."""
    ticket = _found(db.get_ticket(ticket_id))
    return suggest(ticket["subject"], ticket["body"])


# Serve the built React app from the same process, so there is one thing to run.
if FRONTEND_DIST.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True))
