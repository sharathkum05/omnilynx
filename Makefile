PYTHON ?= python3
VENV := backend/.venv/bin
# Empty files that record when each part was last installed. Make compares their
# dates with what they depend on, so only what has changed is installed again.
PYTHON_READY := backend/.venv/.installed
NODE_READY := frontend/node_modules/.installed
FRONTEND_FILES := $(shell find frontend/src frontend/public -type f) $(wildcard frontend/*.html frontend/*.json frontend/*.ts)
LARGE_DATABASE_URL ?= postgresql://localhost/ticket_triage_100k

.PHONY: install db run run-large test dev-api dev-web

install: $(PYTHON_READY) frontend/dist/index.html

$(PYTHON_READY): backend/requirements.txt
	@$(PYTHON) -c 'import sys; sys.exit(sys.version_info < (3, 10))' || \
		{ echo "Python 3.10 or newer is required. Try: make run PYTHON=python3.12"; exit 1; }
	$(PYTHON) -m venv backend/.venv
	$(VENV)/pip install --quiet -r backend/requirements.txt
	@touch $@

$(NODE_READY): frontend/package-lock.json
	cd frontend && npm ci
	@touch $@

frontend/dist/index.html: $(NODE_READY) $(FRONTEND_FILES)
	cd frontend && npm run build

# Creates the database if Postgres doesn't have it yet.
db: $(PYTHON_READY)
	@cd backend && .venv/bin/python -m app.db

# Installs whatever is missing or out of date first.
run: install db
	$(VENV)/uvicorn app.main:app --app-dir backend --port 8000

# The app with 100,000 tickets in their own database, next to the normal one.
run-large: install
	@cd backend && DATABASE_URL=$(LARGE_DATABASE_URL) .venv/bin/python -m app.db
	cd backend && DATABASE_URL=$(LARGE_DATABASE_URL) .venv/bin/python -m app.bulk 100000
	cd backend && DATABASE_URL=$(LARGE_DATABASE_URL) .venv/bin/uvicorn app.main:app --port 8001

test: $(PYTHON_READY)
	cd backend && .venv/bin/pytest

# For development, run these two in separate terminals.
dev-api: db
	$(VENV)/uvicorn app.main:app --app-dir backend --port 8000 --reload --reload-dir backend/app

dev-web: $(NODE_READY)
	cd frontend && npm run dev
