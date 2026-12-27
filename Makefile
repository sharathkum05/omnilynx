PYTHON ?= python3
VENV := backend/.venv/bin

.PHONY: install run run-large test dev-api dev-web

install:
	@$(PYTHON) -c 'import sys; sys.exit(sys.version_info < (3, 10))' || \
		{ echo "Python 3.10 or newer is required. Try: make install PYTHON=python3.12"; exit 1; }
	$(PYTHON) -m venv backend/.venv
	$(VENV)/pip install --quiet -r backend/requirements.txt
	cd frontend && npm ci && npm run build

run:
	$(VENV)/uvicorn app.main:app --app-dir backend --port 8000

# The app with 100,000 tickets in their own database, next to the normal one.
run-large:
	cd backend && TICKETS_DB=tickets-100k.db .venv/bin/python -m app.bulk 100000
	cd backend && TICKETS_DB=tickets-100k.db .venv/bin/uvicorn app.main:app --port 8001

test:
	cd backend && .venv/bin/pytest

# For development, run these two in separate terminals.
dev-api:
	$(VENV)/uvicorn app.main:app --app-dir backend --port 8000 --reload --reload-dir backend/app

dev-web:
	cd frontend && npm run dev
