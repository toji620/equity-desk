import { useState } from "react";
import type { SupportedSymbol } from "./api/client";
import { CommandBar } from "./components/CommandBar";
import { PricePanel } from "./components/PricePanel";
import { StatusBar } from "./components/StatusBar";
import { Watchlist } from "./components/Watchlist";

export function App() {
  const [symbol, setSymbol] = useState<SupportedSymbol>("AAPL");

  return (
    <div className="app">
      <CommandBar />
      <Watchlist selected={symbol} onSelect={setSymbol} />
      {/* The key gives each symbol a fresh panel, scrolled to the top. */}
      <PricePanel key={symbol} symbol={symbol} />
      <StatusBar symbol={symbol} />
    </div>
  );
}
