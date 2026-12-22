# 1. SQLite rather than PostgreSQL

Date: 2026-12-22. Status: accepted, in use.

## Context

V1 must keep a watchlist and saved prices across restarts. It has one user on one laptop and five symbols.

## Decision

Use SQLite through Python's built-in `sqlite3` module.

## Alternative rejected

PostgreSQL handles many simultaneous writers, but it is a separate server to install, start and secure. One user gains nothing from that.

## Consequences

Every read and write opens its own short connection, so threads never share one. Setup stays short and the data is one local file, which Git ignores. SQLite allows one writer at a time. If the app ever serves many users, this decision should be revisited.
