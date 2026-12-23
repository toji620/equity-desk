/** A price line with one filing marked on it, as in the chart. */
export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M2 16 8 8l6 4 8-9" />
      <path className="stem" d="M14 12v10" />
      <circle cx="14" cy="12" r="3" />
    </svg>
  );
}
