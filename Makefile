.PHONY: setup setup-live check-live dev dev-api dev-web test e2e speed lint format

# Pass .env to the API only when the file exists. Demo mode does not need it.
ENV_FILE := $(if $(wildcard .env),--env-file ../.env)

setup:
	cd backend && uv sync --locked
	cd frontend && npm ci

# Adds OpenBB, which live SEC filings need.
setup-live: setup
	cd backend && uv sync --locked --extra live

# Uses real requests. SYMBOL can be changed: make check-live SYMBOL=NVDA
SYMBOL ?= AAPL
check-live:
	cd backend && uv run $(ENV_FILE) python scripts/check_live.py $(SYMBOL)

# Runs both servers. Ctrl+C stops both.
dev:
	@$(MAKE) -j2 dev-api dev-web

dev-api:
	cd backend && uv run $(ENV_FILE) uvicorn --factory equity_desk.main:create_app --host 127.0.0.1 --port 8000 --reload

dev-web:
	cd frontend && npm run dev

test:
	cd backend && uv run pytest
	cd frontend && npm test

# Browser tests. They use their own ports and a temporary database.
e2e:
	cd frontend && npx playwright install chromium-headless-shell && npm run e2e

speed:
	cd frontend && npx playwright install chromium-headless-shell && npm run speed

lint:
	cd backend && uv run ruff format --check . && uv run ruff check . && uv run mypy
	cd frontend && npm run lint && npm run typecheck

format:
	cd backend && uv run ruff format . && uv run ruff check --fix .
