import { Link } from "react-router";
import { AppHeader, HEADER_NAV_LINK_CLASS, useTranslation } from "@gallery/ui";

/**
 * Extra header links. The /map route arrives in W4, which adds `{ to: "/map", labelKey: "nav.map" }`
 * here together with the route; until then no map link shows and /map is the not-found page.
 */
export const EXTRA_NAV: readonly { to: string; labelKey: string }[] = [];

/** The shared app header with the site's navigation; the app name links home. */
export function Header() {
  const { t } = useTranslation();
  return (
    <AppHeader
      renderTitle={(props) => <Link to="/" {...props} />}
      nav={
        <>
          <Link to="/" className={HEADER_NAV_LINK_CLASS}>
            {t("nav.gallery")}
          </Link>
          {EXTRA_NAV.map((item) => (
            <Link key={item.to} to={item.to} className={HEADER_NAV_LINK_CLASS}>
              {t(item.labelKey)}
            </Link>
          ))}
        </>
      }
    />
  );
}
