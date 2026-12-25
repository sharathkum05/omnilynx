"""Request and response shapes, and the validation that goes with them."""

from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    EmailStr,
    StringConstraints,
    model_validator,
)

Status = Literal["open", "in_progress", "resolved"]
Priority = Literal["low", "medium", "high", "urgent"]

MAX_TAGS = 10
MAX_TAG_LENGTH = 30


def _required(value: str) -> str:
    if not value:
        raise ValueError("This field can't be empty")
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
Tags = Annotated[list[str], AfterValidator(clean_tags)]


class TicketCreate(BaseModel):
    # Unknown fields are rejected, so sending "priority" is an error rather
    # than being silently ignored.
    model_config = ConfigDict(extra="forbid")

    customer_email: EmailStr
    subject: Subject
    body: Body


class TicketUpdate(BaseModel):
    """Every field may be left out, but none may be null."""

    model_config = ConfigDict(extra="forbid")

    status: Status = None
    priority: Priority = None
    tags: Tags = None

    @model_validator(mode="after")
    def _not_empty(self):
        if not self.model_fields_set:
            raise ValueError("Send at least one of status, priority or tags")
        return self


class Ticket(BaseModel):
    id: str
    customer_email: str
    subject: str
    body: str
    created_at: str
    status: Status
    priority: Priority | None
    tags: list[str]


class Suggestion(BaseModel):
    priority: Priority
    tags: list[str]
    source: Literal["llm", "rules"]
