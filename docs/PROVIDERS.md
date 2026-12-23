# Providers

What has been checked about outside data and software, with sources and dates. "Not checked" means it is still an assumption.

No live request has succeeded yet. Prices need a Massive API key and SEC requests need a contact address, and neither has been set. `make check-live` makes the first requests once they are in `.env`. All checks below are dated 2026-12-22.

## Massive

| Topic | Finding | Source |
| --- | --- | --- |
| Requests | Five a minute on Stocks Basic. Going over returns HTTP 429. | [Free plan timing](https://massive.com/knowledge-base/article/on-the-free-basic-plan-when-can-i-pull-the-previous-trading-days-data) |
| History | Two years, end of day | [Custom bars](https://massive.com/docs/rest/stocks/aggregates/custom-bars) |
| Release time | 8:15 pm New York time on the same day. Asking for a day before its release returns HTTP 403. | [Free plan timing](https://massive.com/knowledge-base/article/on-the-free-basic-plan-when-can-i-pull-the-previous-trading-days-data) |
| Daily timestamp | From 2026-12-07 a daily bar is stamped 9 pm New York time on the evening before its date | [Custom bars](https://massive.com/docs/rest/stocks/aggregates/custom-bars) |
| Adjustment | Splits only, never dividends | [Adjustments](https://massive.com/knowledge-base/article/is-massives-stock-data-adjusted-for-splits-or-dividends) |
| API key | Accepted in an `Authorization: Bearer` header, which keeps it out of URLs | [Quickstart](https://massive.com/docs/rest/quickstart) |
| Storing data | Allowed for personal, non-commercial use. Stored copies must be deleted within 30 days of the licence ending. | [Market data terms](https://massive.com/legal/market-data-terms-of-service) |
| Showing data | Must not be shared, published or redistributed | [Market data terms](https://massive.com/legal/market-data-terms-of-service) |

Consequences:

- The adapter moves each timestamp forward six hours before taking the date. This gives the right session for the new stamps and for the older midnight ones. Taking the date directly would put every close on the wrong day.
- Requests end at the latest released session.
- Live prices must never appear in a public screenshot, demo or deployment. Only demo data can.

Not checked: whether older bars were restamped, the exact shape of an empty reply, and the parts of the terms about individual exchanges.

## SEC

| Topic | Finding | Source |
| --- | --- | --- |
| Rate | At most ten requests a second | [Accessing EDGAR data](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data) |
| Identity | A User-Agent with a name and a contact email. Undeclared tools are blocked. | [Accessing EDGAR data](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data) |
| Filing list | At least one year or 1,000 filings, whichever is more, with older ones in extra files | [EDGAR APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) |

A request with a client name but no contact was refused with HTTP 403.

## OpenBB

Checked by reading the installed code of `openbb-core` 2.0.1 and `openbb-sec` 2.0.0.

- **Licence:** Apache 2.0, from the [LICENSE file](https://github.com/OpenBB-finance/OpenBB/blob/develop/LICENSE) and PyPI. It is permissive, so it does not decide the licence of this repo, which is MIT. The licences of its dependencies have not been checked.
- **Identity:** it sends the SEC an invented company name and email address. The adapter replaces both with `SEC_CONTACT`.
- **Rate:** it limits itself to nine requests a second.
- **Filings** (`SecCompanyFilingsFetcher`): the app uses `accession_number`, `report_type`, `filing_date`, `report_date` and `report_url`.
- **Statements** (`SecAsFiledStatementsFetcher`): one row per figure, with `order`, `label`, `unit`, `value`, `period_beginning`, `period_ending`, `context_ref` and `tag`. `period_ending` can carry text such as "12 Months Ended".
- **Estimated periods:** when a figure has no `context_ref`, OpenBB guesses the start of its period. It does this for every 52 or 53 week year, such as those of Apple, Nvidia and AMD, because it counts 29 September 2024 to 27 September 2025 as 13 months. The adapter takes the real period from the facts in the same filing, and only when every annual fact with the same tag, end date and size agrees. Otherwise it withholds the figures and links to the document.
- **Per share figures:** OpenBB can multiply these by the scale of the statement, so Microsoft's 18.00 arrived as 18,000,000. It also guesses tags from values, so AMD's 1.00 for 2024 arrived as 1,000,000 shares. The adapter uses the figure stated in the filing when all of its facts agree. Every annual figure must match a fact in the filing, or the statement is withheld.
- **Extra statements:** "income" also matches a separate statement of comprehensive income. The adapter drops it from its heading onwards. AMD's has no such heading, so its last lines stay below the income statement.
- **Dependencies:** it installs about 90 packages, including Pandas and NumPy. This app does not import them, and OpenBB is an optional install that demo mode does not need.

[Decision 4](decisions/0004-openbb-as-an-optional-install.md) explains why it is used at all.

## Lightweight Charts

- **Licence:** Apache 2.0, version 5.4.0.
- **Attribution:** the app must name TradingView, include the text of the NOTICE file and link to tradingview.com. The logo built into the chart covers the link, not the notice. Source: the [README](https://github.com/tradingview/lightweight-charts) and [NOTICE](https://github.com/tradingview/lightweight-charts/blob/master/NOTICE).
