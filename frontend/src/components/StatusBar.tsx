import { useHealth } from "../api/queries";

const MODES = {
  demo: "Demo mode. All prices and filings are invented.",
  live: "Live mode",
};

export function StatusBar() {
  const { data, error } = useHealth();
  return (
    <footer className="status-bar">
      <span>
        {data ? MODES[data.mode] : error ? error.message : "Connecting"}
      </span>
      <span>Commands: symbol, then GP, FIL or FA. WATCH edits the list.</span>
    </footer>
  );
}
