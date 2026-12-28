import * as C from "@radix-ui/react-checkbox";
import { useId, type ReactNode } from "react";
import { cn } from "../lib/utils.ts";

const CHECK_MARK = "\u2713";

export interface CheckboxProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: ReactNode;
  className?: string;
}

export function Checkbox({ checked, onCheckedChange, label, className }: CheckboxProps) {
  const id = useId();
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <C.Root
        id={id}
        checked={checked}
        onCheckedChange={(v) => {
          onCheckedChange(v === true);
        }}
        className="flex h-5 w-5 cursor-pointer items-center justify-center rounded border border-border bg-background transition-colors hover:border-primary data-[state=checked]:bg-primary-fill data-[state=checked]:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <C.Indicator>{CHECK_MARK}</C.Indicator>
      </C.Root>
      <label htmlFor={id} className="cursor-pointer text-sm">
        {label}
      </label>
    </div>
  );
}
