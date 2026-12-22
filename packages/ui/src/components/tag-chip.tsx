import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../lib/utils.ts";

export interface TagChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  label: string;
  count?: number | undefined;
  selected?: boolean;
  /** Extra content such as a check mark; selection is also shown by shape, not color alone. */
  icon?: ReactNode;
}

export function TagChip({ label, count, selected = false, icon, className, type = "button", ...props }: TagChipProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border h-8 px-3 text-sm leading-5 [&_svg]:size-4 [&_svg]:shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        selected
          ? "border-primary bg-primary text-primary-foreground font-semibold"
          : "border-border bg-background text-foreground hover:bg-muted",
        className,
      )}
      {...props}
    >
      {selected ? icon : null}
      <span>{label}</span>
      {count === undefined ? null : <span className="opacity-80">{count}</span>}
    </button>
  );
}
