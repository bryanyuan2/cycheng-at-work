import { useLayoutEffect, useRef } from "react";
import { Link, NavLink, useMatch, useSearchParams } from "react-router";
import { AppHeader, ChartIcon, cn, useTranslation } from "@gallery/ui";
import { parseFilters, serializeFilters } from "../gallery/filters.ts";
import { SortMenu } from "../gallery/SortMenu.tsx";
import { usePhone } from "../gallery/use-phone.ts";
import { ContactLinks } from "./ContactLinks.tsx";

/**
 * On phones the long zh-TW app name may wrap to a second line instead of pushing the menus off
 * screen; from the `sm` width up it stays one line as before.
 */
const TITLE_FIT_CLASS = "min-w-0 shrink max-sm:leading-tight";

/** CSS variable holding the pinned header's height, so the wall's filter row pins right under it. */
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

const STATS_PATH = "/stats";

/** Link to the statistics page (AC-17.9): the icon alone on phones, with its word from the `sm` width up. */
function StatsLink() {
  const { t } = useTranslation();
  return (
    <NavLink
      to={STATS_PATH}
      aria-label={t("site.stats")}
      className="inline-flex h-10 shrink-0 items-center gap-2 rounded-md border border-border px-3 text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 aria-[current=page]:bg-muted"
    >
      <ChartIcon />
      <span className="hidden sm:inline">{t("site.stats")}</span>
    </NavLink>
  );
}

/**
 * The shared app header. The app name (`app.name`) leads home; there is no navigation next to it
 * (FR-8.1, W4.2); at the right are the link to the statistics page and the owner's contact links,
 * on desktop only (owner request, 2026-12-25, AC-8.40). On the wall on phones, the sort menu sits left of the
 * language and theme menus; wider screens have it in the filter row (W4.94, AC-8.14). On the wall the
 * header is pinned to the top together with the filter row (AC-8.70).
 */
export function Header() {
  const onWall = useMatch({ path: "/", end: true }) !== null;
  const phone = usePhone();
  const ref = useRef<HTMLDivElement>(null);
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
        actions={
          <>
            <ContactLinks />
            <StatsLink />
            {onWall && phone ? <WallSortMenu /> : null}
          </>
        }
      />
    </div>
  );
}
