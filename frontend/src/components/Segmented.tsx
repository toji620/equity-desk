interface Props<T extends string> {
  label: string;
  options: readonly { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
  variant?: "tabs" | "box";
}

/** The marker follows the pressed button with CSS anchor positioning. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  variant = "box",
}: Props<T>) {
  return (
    <div className={`segmented ${variant}`} role="group" aria-label={label}>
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
