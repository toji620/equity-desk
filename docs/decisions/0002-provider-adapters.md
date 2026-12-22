# 2. Provider adapters

Date: 2026-12-22. Status: accepted, in use.

## Context

Prices come from invented data or from Massive. Each source has its own field names, and free tiers can change.

## Decision

Routes depend on a small `PriceProvider` interface that returns the app's own `PriceSeries` model. Each source gets an adapter that translates into it.

## Alternative rejected

Calling a source directly inside a route is less code at first. Its field names would then spread through the routes and the frontend, and replacing it would mean changing all of them.

## Consequences

Every provider passes the same validation. Replacing a source means writing one adapter and choosing it in `main.py`, without touching field names elsewhere. The cost is one extra layer to read. Filings and income statements follow the same pattern with their own interface.
