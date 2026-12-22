import type { Status } from "../api/client";
import { formatInstant } from "../lib/format";

interface Props {
  status: Status;
  source: string;
  fetchedAt: string;
  children: string;
}

const SOURCES: Record<string, string> = {
  demo: "demo data",
  massive: "Massive",
  sec: "SEC, through OpenBB",
};

const LABELS: Record<Status, string> = {
  demo: "Invented for the demo.",
  fresh: "Up to date.",
  stale: "Saved copy, out of date.",
};

export function Provenance({ status, source, fetchedAt, children }: Props) {
  return (
    <p className="provenance">
      <strong>{LABELS[status]}</strong> {children} Source:{" "}
      {SOURCES[source] ?? source}, fetched {formatInstant(fetchedAt)}.
    </p>
  );
}
