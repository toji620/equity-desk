import type { Filing } from "../api/client";
import { isSecUrl } from "../lib/secUrl";

export function DocumentLink({ filing }: { filing: Filing }) {
  if (filing.url === null) return <span>Invented, so no document</span>;
  if (!isSecUrl(filing.url)) return <span>Link withheld: not on sec.gov</span>;
  return (
    <a href={filing.url} target="_blank" rel="noopener noreferrer">
      Open {filing.form} on sec.gov
      <span className="visually-hidden">, filed {filing.filing_date}</span>
    </a>
  );
}
