"""Sample tickets, loaded once when the database is empty.

Priorities are not written here: they come from the same rules as new tickets.
"""

from . import db
from .priority import assign_priority

# (customer_email, subject, body, created_at, status, tags)
SEED_TICKETS = [
    ("jane@acme.com", "Can't log in after password reset", "I reset my password twice and still get an error when I sign in. I have a client demo this afternoon.", "2026-12-20T14:03:00Z", "open", ["login"]),
    ("omar@brightloop.io", "Complete outage for our whole team", "Nobody at our company can load the dashboard since 9am. All 40 people are blocked.", "2026-12-23T09:12:00Z", "open", []),
    ("li.wei@northpeak.co", "Charged twice this month", "My card shows two payments of $49 on December 18. Please refund one of them.", "2026-12-19T08:45:00Z", "open", ["billing"]),
    ("sofia@papertrail.org", "Feature request: dark mode", "Our night shift would love a dark theme for the dashboard.", "2026-12-15T21:30:00Z", "open", []),
    ("marcus@fieldnote.com", "Export to CSV is broken", "Clicking Export downloads an empty file. It worked last week.", "2026-12-21T11:20:00Z", "in_progress", ["export"]),
    ("priya@lumenlabs.dev", "How do I add a teammate?", "I would like to invite two colleagues but can't find the setting.", "2026-12-22T16:05:00Z", "open", []),
    ("tom@harborfreight.example.com", "Change the billing address on our account", "We moved offices. Please tell me what you need from us to update the address.", "2026-12-18T13:00:00Z", "open", ["billing"]),
    ("elena@castlebank.example.com", "Possible security breach on our workspace", "We see sign-ins from a country where we have no staff. Please lock the workspace.", "2026-12-23T18:40:00Z", "in_progress", ["security"]),
    ("noah@studioseven.com", "Payment failed but my card is valid", "The renewal was declined. My bank says there is no problem on their side.", "2026-12-20T10:15:00Z", "open", ["billing"]),
    ("grace@openfarm.org", "Typo on the pricing page", "The Team plan says 'unlimted projects'.", "2026-12-14T09:00:00Z", "resolved", ["website"]),
    ("diego@velocity.mx", "The mobile app crashes when I attach a photo", "It closes as soon as I pick an image. Android 16, latest version.", "2026-12-22T07:50:00Z", "open", ["mobile"]),
    ("hannah@bluebird.co", "Invoice for November", "Could you send a copy of our November invoice to our accountant?", "2026-12-16T15:25:00Z", "resolved", ["billing"]),
    ("yuki@kitsune.jp", "Data loss after yesterday's import", "About 300 contacts disappeared after we imported a new file. We need them back.", "2026-12-22T02:10:00Z", "open", ["import"]),
    ("ben@quarry.build", "Webhook deliveries are slow", "Events arrive 10 to 15 minutes late since Monday. They do arrive in the end.", "2026-12-22T19:35:00Z", "open", ["api"]),
    ("amara@sunfield.ng", "Search is not working for archived projects", "Archived projects never appear in results, even with the exact name.", "2026-12-17T12:45:00Z", "in_progress", []),
    ("chloe@atelier.fr", "Feedback on the new onboarding", "The checklist is much clearer than before. The video could be shorter.", "2026-12-13T10:30:00Z", "resolved", []),
    ("raj@stackwell.in", "API is down for production requests", "Every call returns 503 and our checkout depends on it.", "2026-12-24T05:55:00Z", "open", ["api"]),
    ("ingrid@fjordtech.no", "Question about data residency", "Do you store customer data in the EU? Our legal team needs this in writing.", "2026-12-19T14:20:00Z", "open", []),
    ("sam@pixelpush.com", "Locked out of two-factor sign-in", "I lost my phone and have no backup codes.", "2026-12-23T22:05:00Z", "open", ["login"]),
    ("olivia@greenroof.com", "Move from monthly to annual billing", "We would like to switch before the next renewal on January 5.", "2026-12-21T17:10:00Z", "open", ["billing"]),
]


def seed_if_empty() -> None:
    if db.list_tickets():
        return
    for email, subject, body, created_at, status, tags in SEED_TICKETS:
        db.create_ticket(
            customer_email=email,
            subject=subject,
            body=body,
            priority=assign_priority(subject, body),
            status=status,
            tags=tags,
            created_at=created_at,
        )
