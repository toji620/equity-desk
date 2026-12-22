import type { IncomeResponse, SupportedSymbol } from "../api/client";
import { useIncome } from "../api/queries";
import { formatReported, formatUnit } from "../lib/format";
import { DocumentLink } from "./DocumentLink";
import { ProblemNotice } from "./ProblemNotice";
import { Provenance } from "./Provenance";

export function FinancialsView({ symbol }: { symbol: SupportedSymbol }) {
  const { data, error, isFetching, refetch, errorUpdatedAt, dataUpdatedAt } =
    useIncome(symbol);
  const problem = error ?? data?.problem;
  const lead = !data
    ? `No ${symbol} income statement to show.`
    : data.statement
      ? "Showing a saved statement."
      : "The figures are not shown.";

  return (
    <>
      {problem && (
        <ProblemNotice
          lead={lead}
          error={problem}
          since={error ? errorUpdatedAt : dataUpdatedAt}
          onRetry={() => void refetch()}
          busy={isFetching}
        />
      )}
      {!data && !problem && (
        <p role="status">Loading {symbol} income statement</p>
      )}
      {data && (
        <p>
          From the {data.filing.form} filed on {data.filing.filing_date}.{" "}
          <DocumentLink filing={data.filing} />
        </p>
      )}
      {data?.statement && (
        <Statement
          status={data.status}
          failed={error !== null}
          statement={data.statement} />
      )}
    </>
  );
}

interface StatementProps {
  status: IncomeResponse["status"];
  failed: boolean;
  statement: NonNullable<IncomeResponse["statement"]>;
}

function Statement({ status, failed, statement }: StatementProps) {
  return (
    <>
      <Provenance
        status={status}
        failed={failed}
        source={statement.source}
        fetchedAt={statement.fetched_at}
      >
        Annual income statement with the filing’s own labels and order.
      </Provenance>
      <div className="table-scroll">
        <table className="figures">
          <thead>
            <tr>
              <th scope="col">Line</th>
              <th scope="col">Unit</th>
              {statement.periods.map((period) => (
                <th key={period.end} scope="col">
                  Year to {period.end}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {statement.rows.map((row, index) => (
              // Labels can repeat inside one statement, but the order is fixed.
              <tr key={index}>
                <th scope="row">{row.label}</th>
                <td>{row.unit && formatUnit(row.unit)}</td>
                {statement.periods.map((period, column) => {
                  const value = row.values[column];
                  return (
                    <td key={period.end}>
                      {value != null
                        ? formatReported(value)
                        : row.values.length > 0 && "Not given"}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
