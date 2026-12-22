# Roadmap

## V1

| Milestone | Result | State |
| --- | --- | --- |
| 0. Skeleton | Demo closes travel from the API to the screen | Done |
| 1. Prove access | Provider terms checked, one authorised request made per source | Terms checked. Requests wait for a Massive key and an SEC contact address. |
| 2. First chart | `AAPL GP 3M` draws a chart with the correct price change, and repeat lookups use saved data | Done with demo data. Massive adapter tested only on synthetic replies. |
| 3. Research | Filing markers, filing list and annual income statement | Done with demo data. SEC adapter tested only on synthetic replies. |
| 4. Personalise | Saved watchlist, keyboard navigation, responsive layout, and stale, quota and error states | Done |
| 5. Demonstrate | Browser tests, measured speed and a v1.0.0 release | Tests and measurements done. Not released. |

Before v1.0.0, `make check-live` must work for all five companies, with two income statement rows for each compared by hand with the original filing.

[SPEC.md](SPEC.md) has the acceptance tests for each part.

## Later ideas

These are not designed and have no code. The grouping is a first guess at the order.

| Version | Ideas |
| --- | --- |
| V2 | `DES` company description, `COMP` company comparison |
| V3 | `DCF` discounted cash flow, `PORT` portfolio |
| V4 | `ECO` economic data, `HEAT` heat map |
| V5 | `SAC`, still to be defined, and `AI` filing comparison with references and checked figures |
