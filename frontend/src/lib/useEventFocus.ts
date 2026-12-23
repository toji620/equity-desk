import { useState } from "react";
import type { SupportedSymbol } from "../api/client";

/** The filing date being looked at, shared by the chart, lanes and inspector. */
export interface EventFocus {
  pinned: string | null;
  /** The hovered date, or the pinned one when nothing is hovered. */
  active: string | null;
  /**
   * Call it on pointer move, not enter. React misses the enter when whatever
   * was under the pointer has just been removed. Repeats do nothing.
   */
  hover: (date: string | null) => void;
  /** Pins a date, or unpins it when it is already pinned. */
  toggle: (date: string) => void;
  clear: () => void;
}

export function useEventFocus(symbol: SupportedSymbol): EventFocus {
  // Kept with its company, so a date never carries over to another one.
  const [pin, setPin] = useState({ symbol, date: null as string | null });
  const [preview, setPreview] = useState({ symbol, date: null as string | null });
  const pinned = pin.symbol === symbol ? pin.date : null;
  const hovered = preview.symbol === symbol ? preview.date : null;

  return {
    pinned,
    active: hovered ?? pinned,
    hover: (date) => {
      if (date !== hovered) setPreview({ symbol, date });
    },
    toggle: (date) => setPin({ symbol, date: date === pinned ? null : date }),
    clear: () => setPin({ symbol, date: null }),
  };
}
