/** The shape of what is coming. Only the words are read aloud. */
export function Skeleton({ label, kind }: { label: string; kind: "chart" | "table" }) {
  return (
    <div className={`skeleton ${kind}`}>
      <p role="status">{label}</p>
      {kind === "chart" ? (
        <svg viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 20H400M0 60H400M0 100H400" />
        </svg>
      ) : (
        Array.from({ length: 9 }, (_, row) => <i key={row} />)
      )}
    </div>
  );
}
