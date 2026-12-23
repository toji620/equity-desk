import type { Status } from "../api/client";
import { formatInstant } from "../lib/format";

interface Props {
  status: Status;
  /** Set when the last attempt to refresh failed, so this is an old copy. */
  failed: boolean;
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
  stale: "Out of date.",
};

export const sourceName = (source: string) => SOURCES[source] ?? source;

export function Provenance({ status, failed, source, fetchedAt, children }: Props) {
  const shown = failed && status === "fresh" ? "stale" : status;
  return (
    <p className="provenance">
      <strong>{LABELS[shown]}</strong> {children} Source:{" "}
      {sourceName(source)}, fetched {formatInstant(fetchedAt)}.
    </p>
  );
}
