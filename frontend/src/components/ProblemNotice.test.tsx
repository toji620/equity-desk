import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ProblemNotice } from "./ProblemNotice";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test.each([
  [null, "Retry"],
  [30, "Retry in 30 s"],
])("a later failure with a wait of %s says %s at once", (wait, label) => {
  vi.useFakeTimers();
  const notice = (since: number, retry_after: number | null) => (
    <ProblemNotice
      lead=""
      error={{ code: "x", message: "Down.", retry_after }}
      since={since}
      onRetry={() => {}}
      busy={false}
    />
  );
  const { rerender } = render(notice(Date.now(), null));
  vi.advanceTimersByTime(300_000);
  rerender(notice(Date.now(), wait));
  expect(screen.getByRole("button").textContent).toBe(label);
});
