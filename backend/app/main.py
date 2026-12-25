from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import db
from .priority import assign_priority
from .schemas import Priority, Status, Suggestion, Ticket, TicketCreate, TicketUpdate
from .seed import seed_if_empty
from .suggest import suggest

ROOT = Path(__file__).resolve().parents[2]
FRONTEND_DIST = ROOT / "frontend" / "dist"

load_dotenv(ROOT / ".env")


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init_db()
    seed_if_empty()
    yield


app = FastAPI(title="Ticket triage", lifespan=lifespan)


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


@app.get("/api/tickets", response_model=list[Ticket])
def list_tickets(
    status: Status | None = None, priority: Priority | None = None, q: str | None = None
):
    return db.list_tickets(status=status, priority=priority, q=q)


@app.post("/api/tickets", response_model=Ticket, status_code=201)
def create_ticket(data: TicketCreate):
    return db.create_ticket(
        **data.model_dump(), priority=assign_priority(data.subject, data.body)
    )


@app.patch("/api/tickets/{ticket_id}", response_model=Ticket)
def update_ticket(ticket_id: str, data: TicketUpdate):
    return _found(db.update_ticket(ticket_id, data.model_dump(exclude_unset=True)))


@app.post("/api/tickets/{ticket_id}/suggest", response_model=Suggestion)
def suggest_triage(ticket_id: str):
    """Return a suggestion only. The agent applies it with a normal update."""
    ticket = _found(db.get_ticket(ticket_id))
    return suggest(ticket["subject"], ticket["body"])


# Serve the built React app from the same process, so there is one thing to run.
if FRONTEND_DIST.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True))
