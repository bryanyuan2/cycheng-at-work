// One folded setting of an edit panel (W4.93): its name and current value on one line, the controls
// inside. A native disclosure, so it works with the keyboard and stays open while photos change.

import type { ReactNode } from "react";
import { ChevronRightIcon } from "@gallery/ui";

export interface FoldedRowProps {
  label: string;
  /** Current value, shown while folded too. */
  value?: ReactNode;
  children: ReactNode;
}

export function FoldedRow({ label, value, children }: FoldedRowProps) {
  return (
    <details data-folded-row="" className="group border-t border-border">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded py-2 text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <span className="shrink-0">{label}</span>
        <span className="ml-auto min-w-0 truncate text-right text-muted-foreground">{value}</span>
        <span aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-90 [&_svg]:size-4">
          <ChevronRightIcon />
        </span>
      </summary>
      <div className="flex min-w-0 flex-col gap-3 pb-4 pt-1">{children}</div>
    </details>
  );
}
