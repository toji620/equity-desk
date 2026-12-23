export const clamp = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(high, value));

export const prefersStillness = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const DURATION_MS = 180;

/** Calls step from just above 0 to 1, easing out. Returns a way to stop. */
export function glide(step: (progress: number) => void): () => void {
  if (prefersStillness()) {
    step(1);
    return () => {};
  }
  const start = performance.now();
  let frame = requestAnimationFrame(function next(now) {
    const t = clamp((now - start) / DURATION_MS, 0, 1);
    step(1 - (1 - t) ** 3);
    if (t < 1) frame = requestAnimationFrame(next);
  });
  return () => cancelAnimationFrame(frame);
}
