import { useLayoutEffect, useRef } from "react";
import { Link, useMatch } from "react-router";
import { AppHeader, PhoneHeader, cn } from "@gallery/ui";
import { usePhone } from "../gallery/use-phone.ts";
import { ContactLinks } from "./ContactLinks.tsx";
import { PhoneMenu } from "./PhoneMenu.tsx";

/** The app name may shrink rather than push the menus off screen. */
const TITLE_FIT_CLASS = "min-w-0 shrink max-sm:leading-tight";

/** CSS variable holding the pinned header's height, so the wall's filter row pins right under it. */
export const HEADER_HEIGHT_VAR = "--site-header-h";

/**
 * The shared app header. The app name (`app.name`) is the only link and leads home; there is
 * no navigation next to it (FR-8.1, W4.2); the owner's contact links sit at the right on every page
 * from the `lg` width up (owner request, 2026-12-25, AC-8.40). Phones have a short header with one menu
 * (AC-8.84), which gives way to the photo page's toolbar (AC-8.86). On the wall the header is pinned to
 * the top together with the filter row (AC-8.70).
 */
export function Header() {
  const onWall = useMatch({ path: "/", end: true }) !== null;
  const phone = usePhone();
  const ref = useRef<HTMLDivElement>(null);
  // On the wall the header is pinned to the top (owner request, 2026-12-25, AC-8.70); its height,
  // which differs between phones and wider screens, is published for the rows pinned under it.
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
  // The photo page marks its toolbar with `data-phone-header` and draws it over this header, which
  // keeps its room so that nothing moves when the photo arrives.
  const place = cn(onWall && "sticky top-0 z-30 bg-background", phone && "group-has-data-phone-header/app:invisible");
  return (
    <div ref={ref} className={place}>
      {phone ? (
        <PhoneHeader renderTitle={(title) => <Link to="/" {...title} />} menu={<PhoneMenu withSort={onWall} />} />
      ) : (
        <AppHeader
          renderTitle={({ className, children }) => <Link to="/" className={cn(className, TITLE_FIT_CLASS, "transition-opacity hover:opacity-75")}>{children}</Link>}
          actions={<ContactLinks />}
        />
      )}
    </div>
  );
}
