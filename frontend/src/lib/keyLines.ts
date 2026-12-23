/** Sales, profit and earnings per share, by the names filings give them. */
export const KEY_LINES = [
  /^(total )?(net )?(revenues?|sales)$/i,
  /^net income$/i,
  /diluted.*(per share)|^diluted$/i,
];

export const isKeyLine = (row: { label: string; unit: string | null }) =>
  row.unit !== "shares" && KEY_LINES.some((line) => line.test(row.label));
