"""Request and response shapes, and the validation that goes with them."""

from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    StringConstraints,
    model_validator,
)

from .agents import AGENT_IDS

Status = Literal["open", "in_progress", "resolved"]
Priority = Literal["low", "medium", "high", "urgent"]
TicketType = Literal["incident", "question", "request"]

MAX_TAGS = 10
MAX_TAG_LENGTH = 30


def _required(value: str) -> str:
    if not value:
        raise ValueError("This field can't be empty")
    if "\0" in value:  # Postgres can't store it
        raise ValueError("This field contains a character that can't be saved")
    return value


def _known_agent(value: str) -> str:
    if value not in AGENT_IDS:
        raise ValueError("Choose someone on the team")
    return value


def clean_tags(tags: list[str]) -> list[str]:
    """Trim, lowercase and de-duplicate, keeping the original order."""
    tags = list(dict.fromkeys(tag.strip().lower() for tag in tags))
    if any(not tag or len(tag) > MAX_TAG_LENGTH for tag in tags):
        raise ValueError(f"Each tag must be 1 to {MAX_TAG_LENGTH} characters")
    if len(tags) > MAX_TAGS:
        raise ValueError(f"A ticket can have at most {MAX_TAGS} tags")
    return tags


Subject = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=200), AfterValidator(_required)
]
Body = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=10_000), AfterValidator(_required)
]
AgentId = Annotated[str, AfterValidator(_known_agent)]
Tags = Annotated[list[str], AfterValidator(clean_tags)]


class TicketFilters(BaseModel):
    """Values within one filter widen the result; separate filters narrow it."""

    q: Annotated[str, StringConstraints(max_length=200)] = ""
    status: list[Status] = []
    priority: list[Priority | Literal["none"]] = []
    type: list[TicketType] = []
    assignee: list[Literal["unassigned"] | AgentId] = []


class TicketQuery(TicketFilters):
    sort: Literal[
        "inbox", "key", "type", "subject", "status", "priority", "assignee", "customer", "received"
    ] = "inbox"
    descending: bool = False
    limit: Annotated[int, Field(ge=1, le=100)] = 50
    page: Annotated[int, Field(ge=1, le=1_000_000)] = 1
    cursor: Annotated[str, StringConstraints(max_length=2000)] | None = None


class TicketCreate(BaseModel):
    # Unknown fields are rejected, so sending "priority" is an error rather
    # than being silently ignored.
    model_config = ConfigDict(extra="forbid")

    customer_email: EmailStr
    subject: Subject
    body: Body


class TicketUpdate(BaseModel):
    """Every field may be left out. Only assignee may be null, meaning unassigned."""

    model_config = ConfigDict(extra="forbid")

    subject: Subject = None
    status: Status = None
    priority: Priority = None
    type: TicketType = None
    assignee: AgentId | None = None
    tags: Tags = None

    @model_validator(mode="after")
    def _not_empty(self):
        if not self.model_fields_set:
            raise ValueError("Send at least one of subject, status, priority, type, assignee or tags")
        return self


class CommentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    body: Body


class Agent(BaseModel):
    id: str
    name: str


class Activity(BaseModel):
    id: int
    ticket_id: str
    subject: str
    kind: Literal["created", "comment", "change"]
    actor: str | None
    created_at: str
    body: str | None
    field: str | None
    old_value: str | None
    new_value: str | None


class Ticket(BaseModel):
    id: str
    customer_email: str
    subject: str
    body: str
    created_at: str
    status: Status
    priority: Priority | None
    # What set the priority. Null once a person picks another one.
    priority_source: Literal["llm", "rules"] | None
    type: TicketType
    assignee: str | None
    tags: list[str]


class TicketPage(BaseModel):
    tickets: list[Ticket]
    # Null on the last page.
    next_cursor: str | None


class TicketCount(BaseModel):
    status: Status
    priority: Priority | None
    type: TicketType
    assignee: str | None
    count: int


class Suggestion(BaseModel):
    priority: Priority
    tags: list[str]
    source: Literal["llm", "rules"]
    # Why the LLM wasn't used, when it wasn't.
    fallback_reason: str | None = None
    # How long the LLM call took, if there was one.
    duration_ms: int | None = None
    # What the LLM's answer cost. Null when the rules decided, even though OpenAI
    # may still charge for a call that failed or ran out of time.
    cost_usd: float | None = None


class Decision(Suggestion):
    """How a new ticket got its priority and tags."""

    ticket_id: str
    subject: str
    created_at: str


class RuleSummary(BaseModel):
    priority: Priority
    when: str
    examples: list[str]


Prompt = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=4000), AfterValidator(_required)
]


class PromptUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    prompt: Prompt


class AISettings(BaseModel):
    prompt: str
    default_prompt: str
    fixed_prompt: str
    model: str
    timeout_seconds: float
    # Whether there is a key. The key itself never leaves the server.
    has_key: bool
    rules: list[RuleSummary]


class AITest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    subject: Subject
    body: Body
    prompt: Prompt


class AITestResult(BaseModel):
    # Null when the LLM couldn't answer; `fallback_reason` says why.
    llm: Suggestion | None
    fallback_reason: str | None
    duration_ms: int | None
    rules: Suggestion
