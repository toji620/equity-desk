import { CornerDownLeft, Search } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { SupportedSymbol } from "../api/client";
import { parseCommand, type Command } from "../commands/parse";
import { suggest, type Suggestion } from "../commands/suggest";
import { isTextList, useStored } from "../lib/useStored";

interface Props {
  /** The open company, used to suggest what to look at next. */
  symbol: SupportedSymbol;
  onCommand: (command: Command) => void;
}

/** One field for typed commands and for the palette below it. */
export function CommandBar({ symbol, onCommand }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState(0);
  const [recent, setRecent] = useStored("equity-desk.recent", [], isTextList);

  const items = suggest(text, symbol, recent);
  const active = items[chosen];
  const typed = text.toUpperCase();
  // The rest of the command, shown in grey after what has been typed.
  const rest =
    typed !== "" && active?.text.startsWith(typed) ? active.text.slice(text.length) : "";

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      const command = event.metaKey || event.ctrlKey;
      const isSlash = event.key === "/" && !command;
      const isPalette = event.key.toLowerCase() === "k" && command;
      if (!isSlash && !isPalette) return;
      if (document.querySelector("dialog[open]")) return;
      // No command contains a slash, so pressing it again here types nothing.
      event.preventDefault();
      input.current?.focus();
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function edit(next: string) {
    setText(next);
    setError(null);
    setChosen(0);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setText("");
    setError(null);
    setChosen(0);
    input.current?.blur();
  }

  function run(item: Suggestion) {
    setRecent([item.text, ...recent.filter((old) => old !== item.text)].slice(0, 5));
    close();
    onCommand(item.command);
  }

  function submit() {
    if (active) return run(active);
    const result = parseCommand(text);
    if (!result.ok) setError(result.message);
  }

  function onKeyDown(event: KeyboardEvent) {
    const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (move && items.length > 0) {
      event.preventDefault();
      setOpen(true);
      setChosen((chosen + move + items.length) % items.length);
    } else if (event.key === "Tab" && !event.shiftKey && rest !== "") {
      event.preventDefault();
      edit(active!.text);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  }

  return (
    <div className="command" data-open={open}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Search size={15} aria-hidden="true" />
        <div className="command-field">
          <span className="ghost" aria-hidden="true">
            <span>{text}</span>
            {rest}
          </span>
          <input
            ref={input}
            type="text"
            role="combobox"
            aria-label="Command"
            aria-expanded={open}
            aria-controls="suggestions"
            aria-activedescendant={open && active ? `suggestion-${chosen}` : undefined}
            aria-autocomplete="list"
            aria-invalid={error !== null}
            aria-describedby="command-error"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="Search or type AAPL GP 3M"
            value={text}
            onChange={(event) => edit(event.target.value)}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={onKeyDown}
          />
        </div>
        <kbd>{"\u2318"}K</kbd>
        <kbd>/</kbd>
      </form>
      {/* Pressing the mouse here must not take focus from the field. */}
      <div className="palette" onMouseDown={(event) => event.preventDefault()}>
        <p id="command-error" className="command-error" role="alert">
          {error}
        </p>
        {items.length === 0 && !error && (
          <p className="no-match">No match. Press Enter to see why.</p>
        )}
        <ul id="suggestions" role="listbox" aria-label="Suggestions">
          {open &&
            items.map((item, index) => (
              <li
                key={item.text}
                id={`suggestion-${index}`}
                role="option"
                aria-selected={index === chosen}
                data-group={
                  item.group === items[index - 1]?.group ? undefined : item.group
                }
                ref={(element) => {
                  if (index === chosen) element?.scrollIntoView?.({ block: "nearest" });
                }}
                onPointerMove={() => setChosen(index)}
                onClick={() => run(item)}
              >
                <code>{item.text}</code>
                <span>{item.title}</span>
                <CornerDownLeft size={13} aria-hidden="true" />
              </li>
            ))}
        </ul>
        <footer aria-hidden="true">
          <span>
            <kbd>{"\u2191"}</kbd>
            <kbd>{"\u2193"}</kbd> choose
          </span>
          <span>
            <kbd>Tab</kbd> complete
          </span>
          <span>
            <kbd>Enter</kbd> run
          </span>
          <span>
            <kbd>Esc</kbd> close
          </span>
        </footer>
      </div>
    </div>
  );
}
