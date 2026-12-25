import pytest

from app.priority import assign_priority, assign_type


@pytest.mark.parametrize(
    ("subject", "body", "expected"),
    [
        ("Outage", "Nobody can work", "high"),
        ("Billing", "I was charged twice", "high"),
        ("Can't log in", "Please help", "high"),
        ("Feature request: dark mode", "Thanks", "low"),
        ("Change of address", "We moved offices", "medium"),
    ],
)
def test_each_level(subject, body, expected):
    assert assign_priority(subject, body) == expected


def test_most_severe_match_wins():
    assert assign_priority("Feature request", "Also, there is an outage") == "high"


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
