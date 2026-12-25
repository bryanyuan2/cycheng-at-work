import { useLayoutEffect, useRef } from "react";
import { Link, useMatch, useSearchParams } from "react-router";
import { AppHeader, cn } from "@gallery/ui";
import { parseFilters, serializeFilters } from "../gallery/filters.ts";
import { SortMenu } from "../gallery/SortMenu.tsx";
import { ContactLinks, useWideLayout } from "./ContactLinks.tsx";

/**
 * On phones the long zh-TW app name may wrap to a second line instead of pushing the menus off
 * screen; from the `sm` width up it stays one line as before.
 */
const TITLE_FIT_CLASS = "min-w-0 shrink max-sm:leading-tight";

/** CSS variable holding the pinned header's height, so the wall's tag and year rows pin right under it. */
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
 * no navigation next to it (FR-8.1, W4.2); the owner's contact links sit at the right on every page
 * (owner request, 2026-12-25, AC-8.40). On the wall only, the sort menu sits left of the
 * language and theme menus (owner decision of 2026-12-25, AC-8.14). On the wall the header is
 * pinned to the top together with the tag and year rows (AC-8.70).
 */
export function Header() {
  const onWall = useMatch({ path: "/", end: true }) !== null;
  const ref = useRef<HTMLDivElement>(null);
  // Below the `lg` width the contact links get their own header row, so the app name keeps its room.
  const wide = useWideLayout();
  // On the wall the header is pinned to the top (owner request, 2026-12-25, AC-8.70); its height,
  // which changes when the title wraps on phones, is published for the rows pinned under it.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!onWall || !el) return;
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
  }, [onWall]);
  return (
    <div ref={ref} className={onWall ? "sticky top-0 z-30 bg-background" : undefined}>
      <AppHeader
        renderTitle={({ className, children }) => <Link to="/" className={cn(className, TITLE_FIT_CLASS, "transition-opacity hover:opacity-75")}>{children}</Link>}
        bottomRow={wide ? undefined : <ContactLinks row />}
        actions={
          <>
            {wide ? <ContactLinks /> : null}
            {onWall ? <WallSortMenu /> : null}
          </>
        }
      />
    </div>
  );
}
