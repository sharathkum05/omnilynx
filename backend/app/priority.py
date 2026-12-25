"""Keyword rules that give a new ticket its priority and type.

Levels are checked from most to least severe and the first match wins, so a
ticket mentioning both "outage" and "feature request" is high.
"""

import re

PRIORITY_RULES: list[tuple[str, list[str]]] = [
    (
        "high",
        [
            # Serious harm, or money or data at risk
            r"outage",
            r"(site|service|system|server|app|api|everything) (is |are )?(completely )?down",
            r"(charged|billed) (me |us )?(twice|multiple times)",
            r"double[- ](charged|billed)",
            r"data loss",
            r"lost (all )?(my|our) data",
            r"security (breach|incident)",
            r"(been )?hacked",
            # A customer is blocked, or something is broken
            r"(can't|cannot|can not|unable to) (log ?in|sign ?in|access)",
            r"locked out",
            r"payment (has )?failed",
            r"errors?",
            r"crash(es|ed|ing)?",
            r"(not|isn't|stopped) working",
            r"broken",
        ],
    ),
    (
        "low",
        [
            r"feature request",
            r"how (do|can) i",
            r"feedback",
            r"typos?",
            r"suggestions?",
            r"would be (nice|great)",
        ],
    ),
]

DEFAULT_PRIORITY = "medium"

# What kind of ticket it is. Checked in order, like the priorities.
TYPE_RULES: list[tuple[str, list[str]]] = [
    ("request", [r"feature request", r"would be (nice|great)", r"feedback"]),
    (
        "incident",
        [
            *PRIORITY_RULES[0][1],  # everything that makes a ticket high priority
            r"declined",
            r"disappeared",
            r"slow",
        ],
    ),
    ("question", [r"question", r"how (do|can) i", r"(do|can|does) (you|we|i)", r"where (is|are)"]),
]

DEFAULT_TYPE = "request"

# Used only when the LLM can't suggest tags.
TAG_RULES: list[tuple[str, list[str]]] = [
    ("security", [r"security", r"hacked", r"phishing"]),
    ("outage", [r"outage", r"(is|are) down"]),
    ("billing", [r"charged", r"billed", r"invoices?", r"payments?", r"refunds?"]),
    ("login", [r"log ?in", r"sign ?in", r"passwords?", r"locked out"]),
    ("bug", [r"errors?", r"crash(es|ed|ing)?", r"broken", r"not working"]),
    ("feature-request", [r"feature request", r"would be (nice|great)"]),
]


def _compile(rules: list[tuple[str, list[str]]]) -> list[tuple[str, re.Pattern[str]]]:
    # \b keeps matches to whole words: "terrors" must not match "error".
    return [
        (name, re.compile(rf"\b(?:{'|'.join(patterns)})\b", re.IGNORECASE))
        for name, patterns in rules
    ]


_PRIORITY_PATTERNS = _compile(PRIORITY_RULES)
_TYPE_PATTERNS = _compile(TYPE_RULES)
_TAG_PATTERNS = _compile(TAG_RULES)


def _text(subject: str, body: str) -> str:
    # Phones and email clients often send a curly apostrophe in "can't".
    # The newline stops a phrase from matching across subject and body.
    return f"{subject}\n{body}".replace("\u2019", "'")


def assign_priority(subject: str, body: str) -> str:
    return _first_match(_PRIORITY_PATTERNS, subject, body) or DEFAULT_PRIORITY


def assign_type(subject: str, body: str) -> str:
    return _first_match(_TYPE_PATTERNS, subject, body) or DEFAULT_TYPE


def _first_match(rules: list[tuple[str, re.Pattern[str]]], subject: str, body: str) -> str | None:
    text = _text(subject, body)
    return next((name for name, pattern in rules if pattern.search(text)), None)


def match_tags(subject: str, body: str, limit: int = 3) -> list[str]:
    text = _text(subject, body)
    return [tag for tag, pattern in _TAG_PATTERNS if pattern.search(text)][:limit]
