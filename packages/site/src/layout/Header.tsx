import { Link } from "react-router";
import { AppHeader, HEADER_NAV_LINK_CLASS, useTranslation } from "@gallery/ui";

/** Extra header links after the gallery link. None today: the map shows on the single photo page only. */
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
