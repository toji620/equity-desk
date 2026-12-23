import { useHealth } from "../api/queries";

/** The hatching means invented data. Nothing else in the app uses it. */
export function ConnectionTag() {
  const { data, error } = useHealth();
  if (error) return <span className="connection" data-state="down">API offline</span>;
  if (!data) return <span className="connection" data-state="waiting">Connecting</span>;
  return data.mode === "demo" ? (
    <span className="connection synthetic">Synthetic data</span>
  ) : (
    <span className="connection" data-state="up">
      Connected
    </span>
  );
}
