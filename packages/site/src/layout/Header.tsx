import { Link, useMatch, useSearchParams } from "react-router";
import { AppHeader, cn } from "@gallery/ui";
import { parseFilters, serializeFilters } from "../gallery/filters.ts";
import { SortMenu } from "../gallery/SortMenu.tsx";

/**
 * On phones the long zh-TW app name may wrap to a second line instead of pushing the menus off
 * screen; from the `sm` width up it stays one line as before.
 */
const TITLE_FIT_CLASS = "min-w-0 shrink max-sm:leading-tight";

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
 * no navigation next to it (FR-8.1, W4.2). On the wall only, the sort menu sits left of the
 * language and theme menus (owner decision of 2026-12-25, AC-8.14).
 */
export function Header() {
  const onWall = useMatch({ path: "/", end: true }) !== null;
  return (
    <AppHeader
      renderTitle={({ className, children }) => <Link to="/" className={cn(className, TITLE_FIT_CLASS, "transition-opacity hover:opacity-75")}>{children}</Link>}
      actions={onWall ? <WallSortMenu /> : undefined}
    />
  );
}
