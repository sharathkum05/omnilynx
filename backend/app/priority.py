"""Keyword rules that give a new ticket its priority and type.

- high: the customer can't use the product at all, money or data is at risk, or
  a deadline such as a launch is close
- medium: part of the product has a problem, or nothing below matches
- low: nothing is wrong, so it can wait

Levels are checked from most to least severe and the first match wins, so a
ticket mentioning both "outage" and "feature request" is high.
"""

import re

SERIOUS = [
    # Nobody can use it
    r"outage",
    r"(site|service|system|server|app|api|everything) (is |are )?(completely )?down",
    # This customer can't get in
    r"(can't|cannot|can not|unable to) (log ?in|sign ?in|access)",
    r"locked out",
    # Money
    r"(charged|billed) (me |us )?(twice|two times|multiple times)",
    r"double[- ](charged|billed|payment)",
    r"duplicate (payment|charge|bill|invoice)s?",
    r"payment (has )?failed",
    # Data and security
    r"data loss",
    r"lost (all )?(my|our) (data|files)",
    r"(data|files) (have |has )?(all )?disappeared",
    r"security (breach|incident)",
    r"(been )?hacked",
]

# A real deadline is close. "Launch" alone isn't enough: "the app won't launch"
# is a bug. "Urgent" and "ASAP" aren't here, because they don't say what is due.
TIME_SENSITIVE = [
    r"(prod|production|product|our) (launch|release|deploy|deployment)",
    r"we (launch|are launching|need to launch|release|are releasing|need to release)",
    r"we're (launching|releasing)",
    r"launch(es|ing)? (is )?(today|tonight|tomorrow|this week|next week)",
    r"(go|goes|going) live",
    r"go-live",
    r"deadline",
    r"(by|before|due|need (this|it)) (today|tonight|tomorrow|eod|(the )?end of (the )?day)",
    r"time[- ]sensitive",
]

PRIORITY_RULES: list[tuple[str, list[str]]] = [
    ("high", [*SERIOUS, *TIME_SENSITIVE]),
    (
        "medium",
        [
            r"errors?",
            r"crash(es|ed|ing)?",
            r"(not|isn't|stopped) working",
            r"broken",
            r"slow",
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

# The rules in words, for the /ai page. A test checks every example against them.
RULE_SUMMARY = [
    {
        "priority": "high",
        "when": "The customer can't use the product at all",
        "examples": ["outage", "site is down", "can't log in", "locked out"],
    },
    {
        "priority": "high",
        "when": "Money or data is at risk",
        "examples": ["charged twice", "payment failed", "data loss", "security breach", "hacked"],
    },
    {
        "priority": "high",
        "when": "A deadline is close",
        "examples": ["production launch", "go live", "deadline", "by tomorrow", "time-sensitive"],
    },
    {
        "priority": "medium",
        "when": "Part of the product has a problem, or nothing else matches",
        "examples": ["error", "crashes", "not working", "broken", "slow"],
    },
    {
        "priority": "low",
        "when": "Nothing is wrong, so it can wait",
        "examples": ["how do I", "feedback", "feature request", "suggestion", "typo"],
    },
]

# The rules don't know, so a person should look.
DEFAULT_PRIORITY = "medium"

# What kind of ticket it is. Checked in order, like the priorities.
TYPE_RULES: list[tuple[str, list[str]]] = [
    ("request", [r"feature request", r"would be (nice|great)", r"feedback"]),
    (
        "incident",
        [
            *SERIOUS,  # but not a deadline, which isn't a fault
            *PRIORITY_RULES[1][1],  # medium: part of the product has a problem
            r"declined",
            r"disappeared",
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
