interface Row {
  label: string;
  unit: string | null;
  values: (number | null)[];
}

// Sales, profit and earnings per share, by the names filings give them.
const KEY_LINES = [
  /^(total )?(net )?(revenues?|sales)$/i,
  /^net income$/i,
  /diluted.*(per share)|^diluted$/i,
];

/**
 * The first row for each, when its latest figure is given. Later rows can repeat
 * a label for a breakdown, such as products and services.
 */
export function keyRows<T extends Row>(rows: T[]): T[] {
  return KEY_LINES.flatMap(
    (line) =>
      rows.find(
        (row) => line.test(row.label) && row.values[0] != null && row.unit !== "shares",
      ) ?? [],
  );
}
