# 5. Interface design

Date: 2026-12-23. Status: accepted.

## Context

The first interface worked but treated prices and filings as separate screens. The useful question is what happened around a filing, so both should share one view.

## Decision

- **Events are the interface.** Filings have lanes on the chart's own time axis. Pointing at one anywhere marks it everywhere, and clicking pins it.
- **Each colour has one job.** Mint is price, selection and focus. Amber is only for filings. Red is falls and failures. Hatching means invented data.
- **One command field.** The bar and the palette are the same input, so `/` and Cmd+K lead to the same place.
- **Numbers use IBM Plex Mono** so that columns line up. Everything else uses Inter. Both are served locally, because the app must work offline.
- **Nothing decorative stands in for data.** There is no tab for a statement the app cannot load, and an unopened symbol says "Not loaded".

## Alternatives rejected

**An animation library.** Transitions last 120 to 180 ms and are CSS, apart from the chart's range change and the sliding filing line, which take about 40 lines. A library would add a dependency for no visible gain.

**Loading every watchlist price for the sparklines.** It would spend a whole minute of the live price quota each time the app opens. The watchlist reply includes up to 30 saved closes instead.

## Consequences

The filing lanes depend on positions reported by Lightweight Charts, so a browser test checks that the line and the lane agree. People who ask their system for reduced motion get no animation.
