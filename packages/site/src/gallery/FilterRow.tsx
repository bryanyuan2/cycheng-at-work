import type { ReactNode } from "react";
import { usePhone } from "./use-phone.ts";

/**
 * The one row of filters under the header (W4.94, AC-8.14): the year menu, the tag chips, then
 * whatever the page adds at the right end. Phones put the tag menu first (AC-8.75).
 */
export function FilterRow({ years, tags, children }: { years: ReactNode; tags: ReactNode; children?: ReactNode }) {
  const phone = usePhone();
  return (
    <div data-testid="filter-row" className="mx-auto flex w-full max-w-screen-2xl items-center gap-2 px-4 py-2">
      {phone ? tags : years}
      {phone ? years : tags}
      {children}
    </div>
  );
}
