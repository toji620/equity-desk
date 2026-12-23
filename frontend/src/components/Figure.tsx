import { formatReported } from "../lib/format";

/** The exact reported figure. Trailing zeros are dimmed, never removed. */
export function Figure({ value, unit }: { value: number; unit: string | null }) {
  const text = formatReported(value, unit);
  const zeros = /(,000)+$/.exec(text)?.[0] ?? "";
  if (!zeros) return text;
  return (
    <>
      {text.slice(0, -zeros.length)}
      <span className="zeros">{zeros}</span>
    </>
  );
}
