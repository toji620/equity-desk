import type { IncomeResponse, SupportedSymbol } from "../api/client";
import { useIncome } from "../api/queries";
import { formatPercent, formatUnit } from "../lib/format";
import { keyRows } from "../lib/keyLines";
import { DocumentLink } from "./DocumentLink";
import { Figure } from "./Figure";
import { ProblemNotice } from "./ProblemNotice";
import { Skeleton } from "./Skeleton";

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
        <Skeleton kind="table" label={`Loading ${symbol} income statement`} />
      )}
      {data && (
        <p className="aside">
          From the {data.filing.form} filed on {data.filing.filing_date}.{" "}
          <DocumentLink filing={data.filing} />
        </p>
      )}
      {data?.statement && (
        <Statement statement={data.statement} />
      )}
    </>
  );
}

interface StatementProps {
  statement: NonNullable<IncomeResponse["statement"]>;
}

function Statement({ statement }: StatementProps) {
  const key = keyRows(statement.rows);
  return (
    <>
      <div className="table-scroll">
        <table className="figures">
          <thead>
            <tr>
              <th scope="col">USD unless noted</th>
              {statement.periods.map((period) => (
                <th key={period.end} scope="col">
                  Year to {period.end}
                </th>
              ))}
              {statement.periods.length > 1 && (
                <th scope="col" title="Worked out here from the two latest years">
                  Change on year
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {statement.rows.map((row, index) => (
              // Labels can repeat inside one statement, but the order is fixed.
              <tr
                key={index}
                data-heading={row.values.length === 0}
                data-key={key.includes(row)}
              >
                <th scope="row">
                  {/* A tag from the data file, not printed in the report. */}
                  {row.label.replace(/ \[Abstract\]$/, "")}{" "}
                  {row.unit && (
                    <small className={row.unit === "USD" ? "visually-hidden" : undefined}>
                      {formatUnit(row.unit)}
                    </small>
                  )}
                </th>
                {statement.periods.map((period, column) => {
                  const value = row.values[column];
                  return (
                    <td key={period.end}>
                      {value != null ? (
                        <Figure value={value} unit={row.unit} />
                      ) : (
                        row.values.length > 0 && "Not given"
                      )}
                    </td>
                  );
                })}
                {statement.periods.length > 1 && <td>{yearChange(row.values)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Only between two positive figures, where a percentage has a clear meaning. */
function yearChange([latest, before]: (number | null)[]): string {
  if (latest == null || before == null || latest <= 0 || before <= 0) return "";
  return formatPercent((latest / before - 1) * 100);
}
