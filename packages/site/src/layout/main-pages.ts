import { useLayoutEffect } from "react";
import { NavigationType, useLocation, useMatch, useNavigationType } from "react-router";

/** The photo statistics page's route, below the site's base path. */
export const STATS_PATH = "/stats";

/** The pages of the side menu: the gallery wall and the photo statistics page. */
export type MainPage = "wall" | "stats";

/** Which page of the side menu is shown; undefined on a photo page and the not-found page. */
export function useMainPage(): MainPage | undefined {
  const wall = useMatch({ path: "/", end: true }) !== null;
  const stats = useMatch({ path: STATS_PATH, end: true }) !== null;
  return wall ? "wall" : stats ? "stats" : undefined;
}

/** History state of a link whose page opens at its top, wherever the page before was scrolled to. */
export const OPEN_AT_TOP = { openAtTop: true } as const;

/**
 * Scrolls to the top after a navigation that asked for it with `OPEN_AT_TOP` (AC-8.86). Going
 * back or forward to such an entry, or reloading it, keeps its scroll position.
 */
export function useOpenAtTop(): void {
  const { key, state } = useLocation() as { key: string; state: unknown };
  const type = useNavigationType();
  const asked = typeof state === "object" && state !== null && "openAtTop" in state;
  useLayoutEffect(() => {
    if (asked && type !== NavigationType.Pop) window.scrollTo(0, 0);
  }, [key, asked, type]);
}
