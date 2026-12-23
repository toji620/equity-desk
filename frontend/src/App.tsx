import { useQueryClient } from "@tanstack/react-query";
import { Keyboard, PanelLeft, PanelRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { RANGES, SYMBOLS, type Range, type View } from "./api/client";
import { useWatchlist } from "./api/queries";
import { CommandBar } from "./components/CommandBar";
import { ConnectionTag } from "./components/ConnectionTag";
import { FilingsView } from "./components/FilingsView";
import { FinancialsView } from "./components/FinancialsView";
import { IconButton } from "./components/IconButton";
import { Inspector } from "./components/Inspector";
import { InstrumentHeader } from "./components/InstrumentHeader";
import { Logo } from "./components/Logo";
import { PriceView } from "./components/PriceView";
import { Segmented } from "./components/Segmented";
import { ShortcutsDialog } from "./components/ShortcutsDialog";
import { Sidebar } from "./components/Sidebar";
import { StatusBar } from "./components/StatusBar";
import { WatchView } from "./components/WatchView";
import { applyCommand, type Screen } from "./lib/screen";
import { useEventFocus } from "./lib/useEventFocus";
import { useScreen } from "./lib/useScreen";
import { useShortcuts } from "./lib/useShortcuts";
import { isBoolean, useStored } from "./lib/useStored";

const VIEW_TABS: { value: View; label: string }[] = [
  { value: "price", label: "Price" },
  { value: "filings", label: "Filings" },
  { value: "financials", label: "Financials" },
];
const RANGE_TABS = RANGES.map((range) => ({ value: range, label: range }));

export function App() {
  const [screen, setScreen] = useScreen();
  const queryClient = useQueryClient();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [sidebar, setSidebar] = useStored("equity-desk.sidebar", true, isBoolean);
  const [inspector, setInspector] = useStored("equity-desk.inspector", true, isBoolean);
  const drawerButton = useRef<HTMLButtonElement>(null);
  const main = useRef<HTMLElement>(null);
  const watchlist = useWatchlist().data;
  const { watch, symbol, view, range } = screen;
  const events = useEventFocus(symbol);
  const focus = {
    ...events,
    toggle: (date: string) => {
      events.toggle(date);
      // A pinned filing is only useful where it can be read.
      if (date !== events.pinned && !inspector) setInspector(true);
    },
  };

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

  function step(by: 1 | -1) {
    const symbols = watchlist?.items.map((item) => item.symbol) ?? [...SYMBOLS];
    if (symbols.length === 0) return;
    const at = symbols.indexOf(symbol);
    const next = at === -1 ? 0 : (at + by + symbols.length) % symbols.length;
    show({ symbol: symbols[next]! });
  }

  const showRange = (chosen: Range) => show({ view: "price", range: chosen });

  useShortcuts({
    p: () => show({ view: "price" }),
    f: () => show({ view: "filings" }),
    i: () => show({ view: "financials" }),
    "1": () => showRange("1M"),
    "2": () => showRange("3M"),
    "3": () => showRange("1Y"),
    j: () => step(1),
    k: () => step(-1),
    "[": () => setSidebar(!sidebar),
    "]": () => setInspector(!inspector),
    "?": () => setHelpOpen(true),
    escape: () => {
      if (!drawerOpen) return events.clear();
      setDrawerOpen(false);
      drawerButton.current?.focus();
    },
  });

  useEffect(() => {
    document.title = `${watch ? "Watchlist" : symbol} | Equity Desk`;
  }, [watch, symbol]);

  return (
    <div className="app" data-sidebar={sidebar} data-inspector={inspector && !watch}>
      <header className="top-bar">
        <div className="brand">
          <Logo />
          <h1>Equity Desk</h1>
        </div>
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
        <CommandBar
          symbol={symbol}
          onCommand={(command) => {
            go(applyCommand(screen, command));
            // Leaves the field, so single-key shortcuts work straight away.
            main.current?.focus();
          }}
        />
        <div className="controls">
          <ConnectionTag />
          <IconButton
            icon={PanelLeft}
            label={sidebar ? "Collapse sidebar" : "Expand sidebar"}
            hint="["
            aria-expanded={sidebar}
            aria-controls="watchlist"
            onClick={() => setSidebar(!sidebar)}
          />
          <IconButton
            icon={PanelRight}
            label={inspector ? "Hide inspector" : "Show inspector"}
            hint="]"
            aria-expanded={inspector}
            aria-controls="inspector"
            disabled={watch}
            onClick={() => setInspector(!inspector)}
          />
          <IconButton
            icon={Keyboard}
            label="Keyboard shortcuts"
            hint="?"
            onClick={() => setHelpOpen(true)}
          />
        </div>
      </header>
      <Sidebar
        selected={watch ? null : symbol}
        drawerOpen={drawerOpen}
        onSelect={(chosen) => show({ symbol: chosen })}
        onEdit={() => show({ watch: true })}
      />
      <main ref={main} tabIndex={-1}>
        {watch ? (
          <WatchView onOpen={(chosen) => show({ symbol: chosen })} />
        ) : (
          <>
            <InstrumentHeader symbol={symbol} range={range} />
            <div className="toolbar">
              <Segmented
                variant="tabs"
                label="View"
                options={VIEW_TABS}
                value={view}
                onChange={(chosen) => show({ view: chosen })}
              />
              {view === "price" && (
                <Segmented
                  label="Range"
                  options={RANGE_TABS}
                  value={range}
                  onChange={(chosen) => show({ range: chosen })}
                />
              )}
            </div>
            {/* The key gives each company a fresh view. */}
            {view === "price" && (
              <PriceView key={symbol} symbol={symbol} range={range} focus={focus} />
            )}
            {view === "filings" && (
              <FilingsView key={symbol} symbol={symbol} focus={focus} />
            )}
            {view === "financials" && <FinancialsView key={symbol} symbol={symbol} />}
          </>
        )}
      </main>
      {!watch && <Inspector symbol={symbol} open={inspector} focus={focus} />}
      <StatusBar symbol={symbol} onHelp={() => setHelpOpen(true)} />
      <ShortcutsDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
