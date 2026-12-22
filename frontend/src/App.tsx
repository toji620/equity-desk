import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { View } from "./api/client";
import { CommandBar } from "./components/CommandBar";
import { FilingsView } from "./components/FilingsView";
import { FinancialsView } from "./components/FinancialsView";
import { PriceView } from "./components/PriceView";
import { StatusBar } from "./components/StatusBar";
import { Watchlist } from "./components/Watchlist";
import { WatchView } from "./components/WatchView";
import { applyCommand, VIEWS, type Screen } from "./lib/screen";
import { useScreen } from "./lib/useScreen";

const VIEW_NAMES: Record<View, string> = {
  price: "Price",
  filings: "Filings",
  financials: "Financials",
};

export function App() {
  const [screen, setScreen] = useScreen();
  const queryClient = useQueryClient();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerButton = useRef<HTMLButtonElement>(null);
  const { watch, symbol, view, range } = screen;

  function go(next: Screen) {
    if (drawerOpen) {
      // The drawer is about to hide whatever has focus inside it.
      drawerButton.current?.focus();
      setDrawerOpen(false);
    }
    // A new view checks the age of its data when it appears. Asking again for
    // the one already open has to do that here.
    if (next.symbol === symbol && next.view === view) {
      void queryClient.refetchQueries({ type: "active", stale: true });
    }
    setScreen(next);
  }

  const show = (change: Partial<Screen>) =>
    go({ ...screen, watch: false, ...change });

  useEffect(() => {
    document.title = `${watch ? "Watchlist" : symbol} | Equity Desk`;
  }, [watch, symbol]);

  // The drawer exists only at phone width. Escape closes it.
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setDrawerOpen(false);
      drawerButton.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  return (
    <div className="app">
      <CommandBar
        onCommand={(command) => go(applyCommand(screen, command))}
      >
        <button
          ref={drawerButton}
          type="button"
          className="drawer-button"
          aria-expanded={drawerOpen}
          aria-controls="watchlist"
          onClick={() => setDrawerOpen(!drawerOpen)}
        >
          Watchlist
        </button>
      </CommandBar>
      <Watchlist
        selected={watch ? null : symbol}
        open={drawerOpen}
        onSelect={(chosen) => show({ symbol: chosen })}
        onEdit={() => show({ watch: true })}
      />
      <main>
        {watch ? (
          <>
            <h2>Edit watchlist</h2>
            <WatchView onOpen={(chosen) => show({ symbol: chosen })} />
          </>
        ) : (
          <>
            <div className="title-row">
              <h2>{symbol}</h2>
              <div className="views" role="group" aria-label="View">
                {VIEWS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={option === view}
                    onClick={() => show({ view: option })}
                  >
                    {VIEW_NAMES[option]}
                  </button>
                ))}
              </div>
            </div>
            {/* The key gives each company a fresh view with nothing selected. */}
            {view === "price" && (
              <PriceView
                key={symbol}
                symbol={symbol}
                range={range}
                onRange={(chosen) => show({ range: chosen })}
              />
            )}
            {view === "filings" && <FilingsView key={symbol} symbol={symbol} />}
            {view === "financials" && (
              <FinancialsView key={symbol} symbol={symbol} />
            )}
          </>
        )}
      </main>
      <StatusBar />
    </div>
  );
}
