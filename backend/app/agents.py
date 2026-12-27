"""The support team.

There are no logins yet, so the team is a fixed list and each request says who
is making it. That is enough for assignment and history, but it is not security.
"""

AGENTS = [
    {"id": "sharath", "name": "Sharath"},
    {"id": "noah", "name": "Noah Levan"},
    {"id": "boris", "name": "Boris"},
]

AGENT_IDS = {agent["id"] for agent in AGENTS}
