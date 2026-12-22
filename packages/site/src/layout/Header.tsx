import { Link } from "react-router";
import { Dropdown, LANGUAGES, isLanguage, useLanguage, useTheme, useTranslation, type ThemeChoice } from "@gallery/ui";
import { GlobeIcon, MoonIcon, SunIcon } from "./icons.tsx";

/**
 * Extra header links. The /map route arrives in W4, which adds `{ to: "/map", labelKey: "nav.map" }`
 * here together with the route; until then no map link shows and /map is the not-found page.
 */
export const EXTRA_NAV: readonly { to: string; labelKey: string }[] = [];

const THEMES: readonly ThemeChoice[] = ["system", "light", "dark"];

function isTheme(v: string): v is ThemeChoice {
  return (THEMES as readonly string[]).includes(v);
}

export function Header() {
  const { t } = useTranslation();
  const { lang, setLanguage } = useLanguage();
  const { theme, resolvedTheme, setTheme } = useTheme();
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex w-full max-w-screen-2xl items-center gap-3 px-4 py-3">
        <Link to="/" className="shrink-0 text-lg font-semibold">
          {t("app.name")}
        </Link>
        <nav aria-label={t("nav.label")} className="flex min-w-0 gap-3 text-sm">
          <Link to="/" className="hover:underline">
            {t("nav.gallery")}
          </Link>
          {EXTRA_NAV.map((item) => (
            <Link key={item.to} to={item.to} className="hover:underline">
              {t(item.labelKey)}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <Dropdown
            aria-label={t("language.label")}
            label={
              <>
                <GlobeIcon />
                <span className="hidden sm:inline">{t(`language.${lang}`)}</span>
              </>
            }
            options={LANGUAGES.map((l) => ({ value: l, label: t(`language.${l}`) }))}
            value={lang}
            onValueChange={(v) => {
              if (isLanguage(v)) void setLanguage(v);
            }}
          />
          <Dropdown
            aria-label={t("theme.toggle")}
            label={resolvedTheme === "dark" ? <MoonIcon /> : <SunIcon />}
            options={THEMES.map((v) => ({ value: v, label: t(`theme.${v}`) }))}
            value={theme}
            onValueChange={(v) => {
              if (isTheme(v)) setTheme(v);
            }}
          />
        </div>
      </div>
    </header>
  );
}
