export function CommandBar() {
  return (
    <header className="command-bar">
      <h1>Equity Desk</h1>
      <input
        type="text"
        aria-label="Command"
        placeholder="Commands are not built yet. Choose a symbol instead."
        disabled
      />
    </header>
  );
}
