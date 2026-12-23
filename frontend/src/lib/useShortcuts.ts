import { useEffect, useEffectEvent } from "react";

export const SHORTCUTS: { title: string; keys: [string, string][] }[] = [
  {
    title: "Anywhere",
    keys: [
      ["/ or \u2318K", "Command bar"],
      ["J  K", "Next or previous in the watchlist"],
      ["P  F  I", "Price, filings, income statement"],
      ["1  2  3", "One month, three months, one year"],
      ["[  ]", "Watchlist and inspector panels"],
      ["Esc", "Unpin the filing"],
      ["?", "This list"],
    ],
  },
  {
    title: "On the chart",
    keys: [
      ["\u2190  \u2192", "Move by one session, or ten with Shift"],
      ["Home  End", "First or last session"],
      ["Enter", "Pin the filing on that day"],
      ["+  -", "Zoom in or out"],
      ["0", "Back to the chosen range"],
    ],
  },
];

/** Single keys that work unless the reader is typing or a dialog is open. */
export function useShortcuts(actions: Record<string, () => void>) {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) {
      return;
    }
    const target = event.target;
    if (target instanceof HTMLInputElement) return;
    if (document.querySelector("dialog[open]")) return;
    const action = actions[event.key.toLowerCase()];
    if (!action) return;
    event.preventDefault();
    action();
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}
