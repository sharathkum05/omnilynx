"""Keyword rules that give a new ticket its priority and type.

- urgent: the whole product is down, money or data is at risk, or it is
  time-sensitive
- high: a technical failure stops a customer, such as a login that doesn't work,
  a crash or one service being down
- medium: something works badly but doesn't stop them, or nothing below matches
- low: nothing is wrong, so it can wait

Levels are checked from most to least severe and the first match wins, so a
ticket mentioning both "outage" and "feature request" is urgent.
"""

import re

_CANT = r"(can't|cannot|can not|couldn't|unable to)"
_DOWN = r"(is |are |has been |have been |went )?(still |completely |currently )?down"
_EVERYONE = r"(everyone|everybody|all (of )?(our |the |my )?(users|customers|staff)|(our|the|my) (whole|entire) (team|company|office))"

ALL_DOWN = [
    r"outage",
    rf"(site|website|system|app|platform|everything) {_DOWN}",
    r"everything (is |has )?(broken|stopped working)",
    rf"(broken|down|not working|unavailable|blocked) for {_EVERYONE}",
    r"(nobody|no one|none of us) can (log ?in|sign ?in|access|open|load|use)",
]

MONEY_OR_DATA = [
    r"(charged|billed) (me |us |my card |our card )?(twice|(two|three|four|multiple|several|[2-9]) times)",
    r"double[- ](charged|billed|payment)",
    r"duplicate (payment|charge|bill|invoice)s?",
    r"data loss",
    r"lost (all )?(my|our) (data|files)",
    r"(data|files) (have |has )?(all )?disappeared",
    r"security (breach|incident)",
    r"(been )?hacked",
]

# Something is due soon. "Launch" alone isn't enough: "the app won't launch"
# is a bug. "Urgent" and "ASAP" aren't here, because they don't say what is due.
TIME_SENSITIVE = [
    r"(prod|production|product|our) (launch|release|deploy|deployment)",
    r"we (launch|are launching|need to launch|release|are releasing|need to release)",
    r"we're (launching|releasing)",
    r"launch(es|ing)? (is )?(today|tonight|tomorrow|this week|next week)",
    r"(demo|meeting|presentation|event) (is )?(today|tonight|tomorrow|this (morning|afternoon|evening))",
    r"(go|goes|going) live",
    r"go-live",
    r"deadline",
    r"(by|before|due|need (this|it)) (today|tonight|tomorrow|eod|(the )?end of (the )?day)",
    r"time[- ]sensitive",
]

TECHNICAL_FAILURE = [
    # Getting in
    rf"{_CANT} (log ?in(to)?|sign ?in(to)?)",
    rf"{_CANT} access (anything|(my|our|the) (account|workspace|app|site|service))",
    r"locked out",
    r"(log-?in|sign-?in) (is |page is )?(not working|isn't working|broken|failing|fails)",
    # Crashes
    r"crash(es|ed|ing)?",
    r"(app|site|website) (is |has )?(not|isn't|stopped) working",
    r"(app|site|website|page) (won't|doesn't|does not) (open|start|launch|load)",
    # One service, not the whole product
    rf"(apis?|servers?|services?|databases?|endpoints?|webhooks?|integrations?|dashboard|log-?in|search|checkout|emails?) {_DOWN}",
    r"(http|error|status|returns?|returning) 5\d\d",
    r"5\d\d errors?",
    r"internal server error",
    r"(timeouts?|timed out|timing out)",
    # Paying
    r"(payment|card) (has |was |is |has been )?(failed|declined)",
]

WORKS_BADLY = [
    r"errors?",
    r"(not|isn't|stopped) working",
    r"broken",
    r"slow",
]

PRIORITY_RULES: list[tuple[str, list[str]]] = [
    ("urgent", [*ALL_DOWN, *MONEY_OR_DATA, *TIME_SENSITIVE]),
    ("high", TECHNICAL_FAILURE),
    ("medium", WORKS_BADLY),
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
        "priority": "urgent",
        "when": "The whole product is down",
        "examples": ["outage", "site is down", "nobody can log in", "broken for everyone"],
    },
    {
        "priority": "urgent",
        "when": "Money or data is at risk",
        "examples": ["charged twice", "duplicate payment", "data loss", "security breach", "hacked"],
    },
    {
        "priority": "urgent",
        "when": "Time-sensitive: something is due soon",
        "examples": ["production launch", "go live", "demo this afternoon", "by tomorrow", "deadline"],
    },
    {
        "priority": "high",
        "when": "A technical failure stops a customer from working: the app crashes, "
        "a service is down, or login or payment fails",
        "examples": [
            "app is crashing",
            "API is down",
            "500 error",
            "timeout",
            "can't log in",
            "payment failed",
        ],
    },
    {
        "priority": "medium",
        "when": "Something works badly but doesn't stop them, or nothing else matches",
        "examples": ["error", "not working", "broken", "slow"],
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
            # Not TIME_SENSITIVE: a launch or a demo isn't a fault.
            *ALL_DOWN,
            *MONEY_OR_DATA,
            *TECHNICAL_FAILURE,
            *WORKS_BADLY,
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
    ("outage", [r"outage", r"(is|are|been|went) down"]),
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
