import pytest

from app.priority import assign_priority, assign_type


@pytest.mark.parametrize(
    ("subject", "body", "expected"),
    [
        ("Outage", "Nobody can work", "urgent"),
        ("Our site", "It has been offline. The site has been down for an hour", "urgent"),
        ("Dashboard", "It is broken for all users", "urgent"),
        ("Billing", "I was charged twice", "urgent"),
        ("Billing", "You billed my card 3 times", "urgent"),
        ("Duplicate payment", "Please refund one", "urgent"),
        ("Import", "All our files disappeared", "urgent"),
        ("Can't log in", "Please help", "high"),
        ("My account", "I am locked out", "high"),
        ("Payment failed", "My card is valid", "high"),
        ("Renewal", "My card was declined", "high"),
        ("Access not given", "I need access to the app", "medium"),
        ("Help center", "I can't access the article on exports", "medium"),
        ("Export to CSV is broken", "It worked last week", "medium"),
        ("The app crashes", "When I attach a photo", "high"),
        ("The app won't launch", "Nothing happens", "high"),
        ("API is down", "Every call fails", "high"),
        ("Login is not working", "Please help", "high"),
        ("Reports", "The endpoint returns 503", "high"),
        ("Uploads", "Every request timed out", "high"),
        ("The whole site is down", "Please help", "urgent"),
        ("Pages are slow", "Since Monday", "medium"),
        ("Order 500", "Where is it", "medium"),
        ("How do I add a teammate?", "Thanks", "low"),
        ("Feature request: dark mode", "Thanks", "low"),
        ("Change of address", "We moved offices", "medium"),
    ],
)
def test_each_level(subject, body, expected):
    assert assign_priority(subject, body) == expected


@pytest.mark.parametrize(
    "subject",
    [
        "Prod launch tomorrow",
        "We go live tonight",
        "The deadline is Friday",
        "Need this by tomorrow",
        "Client demo this afternoon",
    ],
)
def test_a_close_deadline_is_urgent_but_not_an_incident(subject):
    assert assign_priority(subject, "Please raise our API limit") == "urgent"
    assert assign_type(subject, "Please raise our API limit") == "request"


@pytest.mark.parametrize(
    "subject", ["Congrats on the launch", "I noticed this today", "URGENT"]
)
def test_similar_words_without_a_deadline_are_not_urgent(subject):
    assert assign_priority(subject, "Thanks") == "medium"


def test_most_severe_match_wins():
    assert assign_priority("Feature request", "Also, there is an outage") == "urgent"
    assert assign_priority("Can't log in", "Nobody can log in since the outage") == "urgent"
    assert assign_priority("Can't log in", "I see an error") == "high"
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
