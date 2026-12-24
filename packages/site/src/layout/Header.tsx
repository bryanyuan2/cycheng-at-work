import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { AppHeader, cn } from "@gallery/ui";
import { ClawdMascot } from "./ClawdMascot.tsx";

/**
 * On phones the long zh-TW app name may wrap to a second line instead of pushing the language
 * and theme menus off screen; from the `sm` width up it stays one line as before.
 */
const TITLE_FIT_CLASS = "min-w-0 shrink max-sm:leading-tight";

/**
 * The shared app header. The app name (`app.name`) is the only link and leads home; there is
 * no navigation next to it (FR-8.1, W4.2). The tagline is a second line under the name, with
 * the Claude Code mascot right after it.
 */
export function Header() {
  const { t } = useTranslation();
  return (
    <AppHeader
      renderTitle={({ className, children }) => <Link to="/" className={cn(className, TITLE_FIT_CLASS, "transition-opacity hover:opacity-75")}>{children}</Link>}
      subtitle={
        <>
          <span className="min-w-0 truncate">{t("app.tagline")}</span>
          <ClawdMascot />
        </>
      }
    />
  );
}
