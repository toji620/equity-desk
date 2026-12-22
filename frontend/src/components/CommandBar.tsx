import { useEffect, useRef, useState, type ReactNode } from "react";
import { parseCommand, type Command } from "../commands/parse";

interface Props {
  onCommand: (command: Command) => void;
  children: ReactNode;
}

export function CommandBar({ onCommand, children }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey) return;
      // No command contains a slash, so pressing it again here types nothing.
      event.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function submit() {
    const result = parseCommand(text);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setError(null);
    setText("");
    onCommand(result.command);
  }

  return (
    <header className="command-bar">
      <h1>Equity Desk</h1>
      {children}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <input
          ref={input}
          type="text"
          aria-label="Command"
          aria-invalid={error !== null}
          aria-describedby="command-error"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="Press / and type a command, such as AAPL GP 3M"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setError(null);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            setText("");
            setError(null);
            event.currentTarget.blur();
          }}
        />
      </form>
      <p id="command-error" className="command-error" role="alert">
        {error}
      </p>
    </header>
  );
}
