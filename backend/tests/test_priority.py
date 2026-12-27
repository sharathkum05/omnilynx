import pytest

from app.priority import assign_priority, assign_type


@pytest.mark.parametrize(
    ("subject", "body", "expected"),
    [
        ("Outage", "Nobody can work", "high"),
        ("Billing", "I was charged twice", "high"),
        ("Can't log in", "Please help", "high"),
        ("Duplicate payment", "Please refund one", "high"),
        ("Import", "All our files disappeared", "high"),
        ("Export to CSV is broken", "It worked last week", "medium"),
        ("The app crashes", "When I attach a photo", "medium"),
        ("How do I add a teammate?", "Thanks", "low"),
        ("Feature request: dark mode", "Thanks", "low"),
        ("Change of address", "We moved offices", "medium"),
    ],
)
def test_each_level(subject, body, expected):
    assert assign_priority(subject, body) == expected


@pytest.mark.parametrize(
    "subject",
    ["Prod launch tomorrow", "We go live tonight", "The deadline is Friday", "Need this by tomorrow"],
)
def test_a_close_deadline_is_high_but_not_an_incident(subject):
    assert assign_priority(subject, "Please raise our API limit") == "high"
    assert assign_type(subject, "Please raise our API limit") == "request"


@pytest.mark.parametrize(
    "subject", ["The app won't launch", "Congrats on the launch", "I noticed this today", "URGENT"]
)
def test_similar_words_without_a_deadline_are_not_high(subject):
    assert assign_priority(subject, "Thanks") == "medium"


def test_most_severe_match_wins():
    assert assign_priority("Feature request", "Also, there is an outage") == "high"
    assert assign_priority("How do I fix this error?", "") == "medium"


def test_ignores_case_and_curly_apostrophes():
    assert assign_priority("CAN\u2019T LOG IN", "") == "high"


def test_matches_whole_words_only():
    assert assign_priority("Night terrors podcast", "Sponsorship") == "medium"


def test_phrase_does_not_match_across_subject_and_body():
    assert assign_priority("Moving our site", "down the road") == "medium"


@pytest.mark.parametrize(
    ("subject", "body", "expected"),
    [
        ("Export is broken", "", "incident"),
        ("Invoices", "How do I download one?", "question"),
        ("Feature request", "The current page is slow to scan", "request"),
        ("Change of address", "We moved offices", "request"),
    ],
)
def test_each_type(subject, body, expected):
    assert assign_type(subject, body) == expected
