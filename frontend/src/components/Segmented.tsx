import type { CSSProperties } from "react";

interface Props<T extends string> {
  label: string;
  options: readonly { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
  variant?: "tabs" | "box";
}

/** Equal columns, so the indicator can slide with a transform alone. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  variant = "box",
}: Props<T>) {
  const index = options.findIndex((option) => option.value === value);
  const style = { "--n": options.length, "--i": index } as CSSProperties;
  return (
    <div className={`segmented ${variant}`} role="group" aria-label={label} style={style}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
          {option.count !== undefined && <span className="count">{option.count}</span>}
        </button>
      ))}
    </div>
  );
}
