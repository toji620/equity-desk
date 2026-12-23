# 4. OpenBB as an optional install

Date: 2026-12-22. Status: accepted. Tried on live filings on 2026-12-23.

## Context

The income statement must keep the filing's own labels, order, periods and units. OpenBB can read these from a filing, but it installs about 90 packages, including Pandas and NumPy, which this project avoids.

## Decision

Use OpenBB's SEC provider behind an adapter and install it only with `make setup-live`. Call its two fetchers directly, which avoids generating the `obb` interface with `openbb-build`. The app's own code does not import Pandas or NumPy.

## Alternative rejected

The SEC's JSON endpoints need no extra packages and would do for the filing list. Their company facts are grouped by accounting concept, without the statement's order or printed labels, so rebuilding the statement would mean parsing filings ourselves.

## Consequences

Demo mode stays small. The adapter depends on OpenBB's internal modules, including one private attribute, so versions are locked and several tests run OpenBB's real code on synthetic data. If live filings turn out not to match, the app shows the document link instead of figures.
