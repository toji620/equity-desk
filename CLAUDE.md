# Equity Desk working rules

A personal equity research terminal: FastAPI in `backend/`, React in `frontend/`. `docs/SPEC.md` is the source of truth, and its Amendments section wins where it disagrees with the rest.

## Commands

| Task | Command |
| --- | --- |
| Install both sides | `make setup` |
| Run both servers | `make dev`, then open http://127.0.0.1:5173 |
| All tests | `make test` |
| Browser tests | `make e2e` |
| Speed targets | `make speed` |
| Add OpenBB for live filings | `make setup-live` |
| Check live sources, using real requests | `make check-live SYMBOL=AAPL` |
| Lint and type checks | `make lint` |
| Format Python | `make format` |
| One backend test | `cd backend && uv run pytest tests/test_api.py -k health` |
| One frontend test | `cd frontend && npm test -- -t "late AAPL"` |

Add Python packages with `uv add` in `backend/` and Node packages with `npm install` in `frontend/`. Commit the lockfile.

TypeScript stays on 6.0 until `typescript-eslint` supports 7.

## Process

- Read `docs/SPEC.md` before starting a milestone. Work on one milestone at a time.
- Propose a short plan and wait for approval before writing code for a milestone.
- Commit locally in small, logical steps. Never push, create a remote or open a PR without explicit permission.
- Run the checks before saying something works. Report failures with their output.

## Teaching

The owner must be able to explain every part of this codebase.

- Before each piece, explain what it does, why it exists and one alternative that was rejected.
- The owner writes these pieces: the command parser, the price change function, the function that matches filings to chart sessions, and the watchlist SQL and routes. Supply the signature, failing tests and hints. Give the solution only when asked for it.
- At the end of a milestone, ask three questions about how it works, and correct any wrong answers.

## Code

- Provider code stays behind an adapter. Provider field names never reach the routes or the frontend.
- Validate data before it replaces good data, and replace it inside a transaction.
- Never invent, interpolate or silently substitute a financial figure. Missing is missing.
- Every displayed figure has a source, a date and a unit.
- Automated tests never touch the network. Fixtures are synthetic and labelled as such.
- No speculative abstractions and no dependencies without a stated reason.

## Security

- Bind the API to `127.0.0.1`.
- Secrets live in `.env` only. Never commit, log or print them. This includes the contact address used in the SEC User-Agent.
- Only open HTTPS filing links on `sec.gov` and its subdomains. Compare the parsed hostname, not a substring.

## Writing

- Do not use em dashes in docs, comments, UI copy or commit messages.
- Write the README plainly: no hype, and no claims about features that do not exist yet.
