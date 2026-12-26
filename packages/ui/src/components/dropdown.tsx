import * as Menu from "@radix-ui/react-dropdown-menu";
import { useState, type ReactNode } from "react";
import { cn } from "../lib/utils.ts";

const CHECK_MARK = "\u2713";

export interface DropdownOption {
  value: string;
  label: string;
}

export interface DropdownProps {
  /** Text on the trigger button. */
  label: ReactNode;
  options: DropdownOption[];
  value: string;
  onValueChange: (value: string) => void;
  "aria-label"?: string;
  className?: string;
}

export function Dropdown({ label, options, value, onValueChange, className, ...rest }: DropdownProps) {
  const [open, setOpen] = useState(false);
  return (
    <Menu.Root open={open} onOpenChange={setOpen}>
      <Menu.Trigger
        // Radix opens on pointerdown, so a swipe that starts on the button would open the menu
        // instead of scrolling the row it is in (AC-8.74). A finger opens it with a tap.
        onPointerDown={(e) => {
          if (e.pointerType === "touch") e.preventDefault();
        }}
        onClick={(e) => {
          if ((e.nativeEvent as PointerEvent).pointerType === "touch") setOpen((o) => !o);
        }}
        aria-label={rest["aria-label"]}
        className={cn(
          "inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-3 text-sm transition-colors hover:border-foreground/50 hover:bg-muted data-[state=open]:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          className,
        )}
      >
        {label}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="end"
          collisionPadding={8}
          // A long list scrolls inside the room the viewport leaves (AC-8.74).
          className="z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-40 overflow-y-auto rounded-md border border-border bg-card p-1 text-card-foreground shadow-md"
        >
          <Menu.RadioGroup value={value} onValueChange={onValueChange}>
            {options.map((o) => (
              <Menu.RadioItem
                key={o.value}
                value={o.value}
                className="flex cursor-pointer items-center gap-2 rounded px-3 py-2 text-sm outline-none data-[highlighted]:bg-muted data-[state=checked]:font-semibold"
              >
                <Menu.ItemIndicator>{CHECK_MARK}</Menu.ItemIndicator>
                {o.label}
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
