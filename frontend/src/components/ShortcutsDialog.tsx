import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { SHORTCUTS } from "../lib/useShortcuts";
import { IconButton } from "./IconButton";

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close?.();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      aria-label="Keyboard shortcuts"
      onClose={onClose}
      onClick={(event) => {
        // Only the backdrop reports the dialog itself as the target.
        if (event.target === dialog.current) onClose();
      }}
    >
      <div className="dialog-inner">
        <header>
          <h2>Keyboard shortcuts</h2>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </header>
        {SHORTCUTS.map(({ title, keys }) => (
          <section key={title}>
            <h3>{title}</h3>
            <dl>
              {keys.map(([key, action]) => (
                <div key={key}>
                  <dt>
                    <kbd>{key}</kbd>
                  </dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <p className="aside">
          Charts use TradingView Lightweight Charts, copyright TradingView, Inc.
        </p>
      </div>
    </dialog>
  );
}
