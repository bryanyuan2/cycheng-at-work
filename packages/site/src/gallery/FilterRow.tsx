import type { ReactNode } from "react";
import { cn } from "@gallery/ui";
import { usePhone } from "./use-phone.ts";

/**
 * The one row of filters under the header (W4.94, AC-8.14): the year menu, the tag chips, then
 * whatever the page adds at the right end. Phones put the tag menu first (AC-8.75). With `roomy`
 * (a day chip is on the row) the tags take a line of their own below the `xl` width: from `lg` up the
 * side menu takes 144 px, and a long tag would not fit beside the other controls (AC-8.14).
 */
export function FilterRow({ years, tags, roomy = false, children }: { years: ReactNode; tags: ReactNode; roomy?: boolean; children?: ReactNode }) {
  const phone = usePhone();
  const ownLine = roomy && !phone;
  return (
    <div data-testid="filter-row" className={cn("mx-auto flex w-full max-w-screen-2xl items-center gap-2 px-4 py-2", ownLine && "max-xl:flex-wrap")}>
      {phone ? tags : years}
      {phone ? years : ownLine ? <div className="flex min-w-0 flex-1 max-xl:order-last max-xl:basis-full">{tags}</div> : tags}
      {children}
    </div>
  );
}
