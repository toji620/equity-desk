# 3. Demo and live data stay apart

Date: 2026-12-22. Status: accepted, in use.

## Context

Demo prices are invented but look plausible. Showing one as if it were real would be the worst mistake this app could make.

## Decision

One setting, `EQUITY_DESK_MODE`, chooses the mode when the API starts, and the default is `demo`. Each mode has its own SQLite file. Live mode never falls back to demo data.

## Alternative rejected

Falling back to demo prices when a live request fails would keep the screen full. It would also show false figures at the moment the user is least likely to notice.

## Consequences

A live failure must appear as a failure. Live mode without keys starts, but says which setting is missing instead of showing figures. Responses carry `source` and `status`, and the interface labels invented prices in words.
