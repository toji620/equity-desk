import type { SupportedSymbol } from "../api/client";
import { useFilings } from "../api/queries";
import { monthsBefore } from "../lib/priceChange";
import { DocumentLink } from "./DocumentLink";
import { ProblemNotice } from "./ProblemNotice";
import { Provenance } from "./Provenance";

const NAMES = {
  "10-K": "Annual report",
  "10-Q": "Quarterly report",
  "8-K": "Current report",
};

export function FilingsView({ symbol }: { symbol: SupportedSymbol }) {
  const { data, error, isFetching, refetch, errorUpdatedAt, dataUpdatedAt } =
    useFilings(symbol);
  const problem = error ?? data?.problem;
  // The API sends more than a year so that the chart can mark all of its days.
  const since = data ? monthsBefore(data.searched_to, 12) : "";
  const lastYear = data?.filings.filter((f) => f.filing_date >= since) ?? [];

  return (
    <>
      {problem && (
        <ProblemNotice
          lead={data ? "Showing a saved list." : `No ${symbol} filings to show.`}
          error={problem}
          since={error ? errorUpdatedAt : dataUpdatedAt}
          onRetry={() => void refetch()}
          busy={isFetching}
        />
      )}
      {!data && !problem && <p role="status">Loading {symbol} filings</p>}
      {data && (
        <>
          <Provenance
            status={data.status}
            failed={error !== null}
            source={data.source}
            fetchedAt={data.fetched_at}
          >
            {`Annual, quarterly and current reports filed from ${since} to ${data.searched_to}.`}
          </Provenance>
          {lastYear.length === 0 ? (
            <p>No reports were filed in this period.</p>
          ) : (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Filed</th>
                    <th scope="col">Form</th>
                    <th scope="col">Period end</th>
                    <th scope="col">Document</th>
                  </tr>
                </thead>
                <tbody>
                  {lastYear.map((filing) => (
                    <tr key={filing.filing_id}>
                      <td>{filing.filing_date}</td>
                      <td>
                        {filing.form} {NAMES[filing.form]}
                      </td>
                      <td>{filing.report_date ?? "Not given"}</td>
                      <td>
                        <DocumentLink filing={filing} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  );
}
