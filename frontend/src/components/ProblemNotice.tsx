import { useEffect, useState } from "react";
import { ApiError, type Problem } from "../api/client";

interface Props {
  /** What the reader is missing or seeing instead, such as "No prices." */
  lead: string;
  error: Error | Problem;
  /** When the failure happened, in milliseconds. The countdown starts here. */
  since: number;
  onRetry: () => void;
  busy: boolean;
}

export function ProblemNotice({ lead, error, since, onRetry, busy }: Props) {
  const problem = error instanceof ApiError ? error.problem : error;
  const wait = "retry_after" in problem ? (problem.retry_after ?? 0) : 0;
  // The clock inside may be a moment old, so never show more than the wait.
  const left = Math.min(wait, useSecondsUntil(since + wait * 1000));

  return (
    <div className="notice">
      <p role="alert">
        {lead} {problem.message}
      </p>
      <button type="button" onClick={onRetry} disabled={busy || left > 0}>
        {busy ? "Retrying" : left > 0 ? `Retry in ${left} s` : "Retry"}
      </button>
    </div>
  );
}

function useSecondsUntil(time: number): number {
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((time - now) / 1000));
  const waiting = left > 0;

  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [waiting]);

  return left;
}
