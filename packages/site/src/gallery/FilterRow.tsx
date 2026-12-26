import type { ReactNode } from "react";
import { cn } from "@gallery/ui";
import { usePhone } from "./use-phone.ts";

/**
 * The one row of filters under the header (W4.94, AC-8.14): the year menu, the tag chips, then
 * whatever the page adds at the right end. With `roomy` (a day chip is on the row) the tags take a
 * line of their own below the `lg` width; on phones they scroll sideways to the screen's edge (AC-8.74).
 */
export function FilterRow({ years, tags, roomy = false, children }: { years: ReactNode; tags: ReactNode; roomy?: boolean; children?: ReactNode }) {
  const phone = usePhone();
  const ownLine = roomy && !phone;
  return (
    <div data-testid="filter-row" className={cn("mx-auto flex w-full max-w-screen-2xl items-center gap-2 px-4 py-2", phone && "gap-1 py-1 pr-0", ownLine && "max-lg:flex-wrap")}>
      {years}
      {ownLine ? <div className="flex min-w-0 flex-1 max-lg:order-last max-lg:basis-full">{tags}</div> : tags}
      {children}
    </div>
  );
}
