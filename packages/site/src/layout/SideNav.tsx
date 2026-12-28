import { Link } from "react-router";
import { BarChartIcon, cn, GridIcon, useTranslation } from "@gallery/ui";
import { OPEN_AT_TOP, STATS_PATH, type MainPage } from "./main-pages.ts";

const LINK_CLASS =
  "flex h-9 items-center gap-2 rounded-md px-2.5 text-sm whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The side menu of the wall and the statistics page (FR-8.1, AC-8.87, AC-8.88), from the `lg` width
 * up. It is fixed right under the pinned header; without a `left` it keeps the horizontal place it
 * has in the page's centered column, so its links line up with the site name at every width.
 */
export function SideNav({ current }: { current: MainPage }) {
  const { t } = useTranslation();
  const items = [
    { page: "wall", to: "/", label: t("site.nav.gallery"), Icon: GridIcon },
    { page: "stats", to: STATS_PATH, label: t("site.nav.stats"), Icon: BarChartIcon },
  ] as const;
  return (
    <nav
      aria-label={t("site.nav.label")}
      className="fixed top-[var(--site-header-h,0px)] z-20 hidden w-36 flex-col gap-1 py-2 pl-4 lg:flex"
    >
      {items.map(({ page, to, label, Icon }) => (
        <Link
          key={page}
          to={to}
          state={OPEN_AT_TOP}
          aria-current={page === current ? "page" : undefined}
          className={cn(LINK_CLASS, page === current ? "bg-muted font-semibold text-foreground" : "text-muted-foreground hover:bg-muted")}
        >
          <Icon className="shrink-0" />
          {label}
        </Link>
      ))}
    </nav>
  );
}
