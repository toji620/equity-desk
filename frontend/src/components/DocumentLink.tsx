import type { Filing } from "../api/client";
import { isSecUrl } from "../lib/secUrl";

export function DocumentLink({ filing }: { filing: Filing }) {
  if (filing.url === null) return <span className="quiet">No document in demo</span>;
  if (!isSecUrl(filing.url)) return <span>Link withheld: not on sec.gov</span>;
  return (
    <a href={filing.url} target="_blank" rel="noopener noreferrer">
      <span className="visually-hidden">Open {filing.form} on</span> sec.gov
      <span className="visually-hidden">, filed {filing.filing_date}</span>
    </a>
  );
}
