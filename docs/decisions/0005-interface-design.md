# 5. Interface design

Date: 2026-12-23. Status: accepted.

## Context

The first interface worked but treated prices and filings as separate screens. The useful question is what happened around a filing, so both should share one view.

## Decision

- **Events are the interface.** Filings have lanes on the chart's own time axis. Pointing at one anywhere marks it everywhere, and clicking pins it.
- **Each colour has one job.** Mint is a rise, red is a fall or a failure and amber is a filing. Selection, focus and links are white, so they never read as data. Hatching means invented data.
- **The chart is drawn around the first close in the range.** Above it is mint and below it is red, so the shape shows the gain or loss. A plain area drew a falling price in the colour of a rise.
- **Every fact appears once.** The status bar is the only place that gives source and freshness. The watchlist gives its date in the heading unless a row differs.
- **Reported figures stay exact.** Trailing zeros are dimmed so that figures can be read in millions without rounding them.
- **One command field.** The bar and the palette are the same input, so `/` and Cmd+K lead to the same place.
- **Numbers use IBM Plex Mono** so that columns line up. Everything else uses Inter. Both are served locally, because the app must work offline.
- **Nothing decorative stands in for data.** There is no tab for a statement the app cannot load, and an unopened symbol says "Not loaded".

## Alternatives rejected

**An animation library.** Transitions last 120 to 180 ms and are CSS, apart from the chart's range change and the sliding filing line, which take about 40 lines. A library would add a dependency for no visible gain.

**Loading every watchlist price for the sparklines.** It would spend a whole minute of the live price quota each time the app opens. The watchlist reply includes up to 30 saved closes instead.

## Consequences

The filing lanes depend on positions reported by Lightweight Charts, so a browser test checks that the line and the lane agree. The dots and stems are drawn by a small plugin inside the chart, which keeps them in step with it while it moves. People who ask their system for reduced motion get no animation.
