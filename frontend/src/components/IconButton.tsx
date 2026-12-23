import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";

interface Props extends ComponentProps<"button"> {
  icon: LucideIcon;
  label: string;
  /** The shortcut, shown in the tooltip. */
  hint?: string;
}

export function IconButton({ icon: Icon, label, hint, className = "", ...rest }: Props) {
  return (
    <button
      type="button"
      aria-label={label}
      className={`icon-button ${className}`}
      data-tip={hint ? `${label}  ${hint}` : label}
      {...rest}
    >
      <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}
