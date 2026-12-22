import type { Filing } from "../api/client";

export interface MatchedFilings {
  date: string;
  filings: Filing[];
}

/** Groups filings by session. A filing with no session on its date is left over. */
export function matchFilings(
  filings: Filing[],
  sessions: string[],
): { matched: MatchedFilings[]; unmatched: Filing[] } {
  const known = new Set(sessions);
  const byDate = new Map<string, Filing[]>();
  const unmatched: Filing[] = [];

  for (const filing of filings) {
    if (!known.has(filing.filing_date)) {
      unmatched.push(filing);
      continue;
    }
    const sameDay = byDate.get(filing.filing_date);
    if (sameDay) sameDay.push(filing);
    else byDate.set(filing.filing_date, [filing]);
  }

  const matched = [...byDate]
    .map(([date, onDate]) => ({ date, filings: onDate }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return { matched, unmatched };
}
