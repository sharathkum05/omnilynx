PYTHON ?= python3
VENV := backend/.venv/bin
LARGE_DATABASE_URL ?= postgresql://localhost/ticket_triage_100k

.PHONY: install db run run-large test dev-api dev-web

install:
	@$(PYTHON) -c 'import sys; sys.exit(sys.version_info < (3, 10))' || \
		{ echo "Python 3.10 or newer is required. Try: make install PYTHON=python3.12"; exit 1; }
	$(PYTHON) -m venv backend/.venv
	$(VENV)/pip install --quiet -r backend/requirements.txt
	cd frontend && npm ci && npm run build

# Creates the database if Postgres doesn't have it yet.
db:
	@cd backend && .venv/bin/python -m app.db

run: db
	$(VENV)/uvicorn app.main:app --app-dir backend --port 8000

# The app with 100,000 tickets in their own database, next to the normal one.
run-large:
	@cd backend && DATABASE_URL=$(LARGE_DATABASE_URL) .venv/bin/python -m app.db
	cd backend && DATABASE_URL=$(LARGE_DATABASE_URL) .venv/bin/python -m app.bulk 100000
	cd backend && DATABASE_URL=$(LARGE_DATABASE_URL) .venv/bin/uvicorn app.main:app --port 8001

test:
	cd backend && .venv/bin/pytest

# For development, run these two in separate terminals.
dev-api: db
	$(VENV)/uvicorn app.main:app --app-dir backend --port 8000 --reload --reload-dir backend/app

dev-web:
	cd frontend && npm run dev
