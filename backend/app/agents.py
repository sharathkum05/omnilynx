"""The support team.

There are no logins yet, so the team is a fixed list and each request says who
is making it. That is enough for assignment and history, but it is not security.
"""

AGENTS = [
    {"id": "maya", "name": "Maya Chen"},
    {"id": "daniel", "name": "Daniel Okafor"},
    {"id": "sara", "name": "Sara Lindqvist"},
    {"id": "arjun", "name": "Arjun Mehta"},
]

AGENT_IDS = {agent["id"] for agent in AGENTS}
