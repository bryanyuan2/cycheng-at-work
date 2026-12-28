import { useLayoutEffect, useRef } from "react";
import { Link, useSearchParams } from "react-router";
import { AppHeader, cn } from "@gallery/ui";
import { parseFilters, serializeFilters } from "../gallery/filters.ts";
import { SortMenu } from "../gallery/SortMenu.tsx";
import { usePhone } from "../gallery/use-phone.ts";
import { ContactLinks } from "./ContactLinks.tsx";
import { OPEN_AT_TOP, useMainPage } from "./main-pages.ts";

/**
 * On phones the long zh-TW app name may wrap to a second line instead of pushing the menus off
 * screen; from the `sm` width up it stays one line as before.
 */
const TITLE_FIT_CLASS = "min-w-0 shrink max-sm:leading-tight";

/** CSS variable holding the pinned header's height, so the wall's filter row and the side menu sit right under it. */
export const HEADER_HEIGHT_VAR = "--site-header-h";

/** The wall's sort menu, reading and writing `sort` in the URL like the wall's other filters. */
function WallSortMenu() {
  const [params, setParams] = useSearchParams();
  const filters = parseFilters(params);
  return (
    <SortMenu
      value={filters.sort}
      onChange={(sort) => {
        setParams(serializeFilters({ ...filters, sort }, params), { replace: true });
      }}
    />
  );
}

/**
 * The shared app header. The app name (`app.name`) is the only link and leads home; there is
 * no navigation next to it (FR-8.1, W4.2); the owner's contact links sit at the right on every page,
 * on desktop only (owner request, 2026-12-25, AC-8.40). On the wall on phones, the sort menu sits left of the
 * language and theme menus; wider screens have it in the filter row (W4.94, AC-8.14). On the wall the
 * header is pinned to the top together with the filter row (AC-8.70), and on the statistics page
 * too, so the side menu under it never moves (AC-8.88).
 */
export function Header() {
  const page = useMainPage();
  const pinned = page !== undefined;
  const phone = usePhone();
  const ref = useRef<HTMLDivElement>(null);
  // The pinned header's height (owner request, 2026-12-25, AC-8.70), which changes when the title
  // wraps on phones, is published for what is pinned under it.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!pinned || !el) return;
    const root = document.documentElement;
    const publish = () => {
      root.style.setProperty(HEADER_HEIGHT_VAR, `${String(el.getBoundingClientRect().height)}px`);
    };
    publish();
    const ro = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(publish);
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      root.style.removeProperty(HEADER_HEIGHT_VAR);
    };
  }, [pinned]);
  return (
    <div ref={ref} className={pinned ? "sticky top-0 z-30 bg-background" : undefined}>
      <AppHeader
        renderTitle={({ className, children }) => <Link to="/" state={page === "stats" ? OPEN_AT_TOP : undefined} className={cn(className, TITLE_FIT_CLASS, "transition-opacity hover:opacity-75")}>{children}</Link>}
        actions={
          <>
            <ContactLinks />
            {page === "wall" && phone ? <WallSortMenu /> : null}
          </>
        }
      />
    </div>
  );
}
