import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../lib/utils.ts";

export interface TagChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  label: string;
  count?: number | undefined;
  selected?: boolean;
  /** Extra content such as a check mark; selection is also shown by shape, not color alone. */
  icon?: ReactNode;
}

/**
 * Text that takes the width of its bold form in both states, so a chip does not widen when it
 * turns font-semibold. The hidden twin draws the same text through CSS, out of the accessible
 * name and of textContent.
 */
function BoldWidth({ text, className }: { text: string; className?: string }) {
  return (
    <span className={cn("inline-flex flex-col", className)}>
      <span>{text}</span>
      <span
        aria-hidden="true"
        data-bold-width={text}
        className="invisible h-0 overflow-hidden font-semibold before:content-[attr(data-bold-width)]"
      />
    </span>
  );
}

/**
 * A chip has the same size selected and unselected, so its row never grows or wraps when it
 * is pressed: without the check icon it pads the room the icon (size-4) and its gap (gap-1)
 * take, 10px a side on top of px-3.
 */
export function TagChip({ label, count, selected = false, icon, className, type = "button", ...props }: TagChipProps) {
  const reserveIcon = icon !== undefined && icon !== null && !selected;
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center gap-1 transition-colors whitespace-nowrap rounded-full border h-8 px-3 text-sm leading-5 [&_svg]:size-4 [&_svg]:shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        reserveIcon && "px-[1.375rem]",
        selected
          ? "border-primary-fill bg-primary-fill text-primary-foreground font-semibold hover:bg-primary-fill/85"
          : "border-border bg-background text-foreground hover:border-foreground/50 hover:bg-muted",
        className,
      )}
      {...props}
    >
      {selected ? icon : null}
      <BoldWidth text={label} />
      {count === undefined ? null : <BoldWidth text={String(count)} className={selected ? undefined : "opacity-80"} />}
    </button>
  );
}
