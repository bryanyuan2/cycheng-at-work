// The app shell header shared by the site and the admin tool (FR-12): app name on the left with
// the tagline and the Claude Code mascot on a second line under it, an optional navigation, then
// the language menu and the theme menu on the right. Its look is the site header's from before
// the move (AC-12.8), plus that second line.
import { useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Dropdown } from "../components/dropdown.tsx";
import { useLanguage } from "../i18n/useLanguage.tsx";
import { LANGUAGES, isLanguage } from "../i18n/languages.ts";
import { useTheme, type ThemeChoice } from "../theme/ThemeProvider.tsx";
import { ClawdMascot } from "./ClawdMascot.tsx";
import { HeaderAurora } from "./HeaderAurora.tsx";
import { EvaIcon, GlobeIcon, MoonIcon, SunIcon } from "./icons.tsx";

export const THEME_CHOICES: readonly ThemeChoice[] = ["system", "light", "dark", "eva"];

export function isThemeChoice(v: string): v is ThemeChoice {
  return (THEME_CHOICES as readonly string[]).includes(v);
}

/** Class list of a navigation link inside the header. */
export const HEADER_NAV_LINK_CLASS = "hover:underline";

/** Language menu: a globe icon, with the language name from the `sm` width up. */
export function LanguageMenu() {
  const { t } = useTranslation();
  const { lang, setLanguage } = useLanguage();
  return (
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
  );
}

/** Theme menu: system, light, dark and EVA; the icon shows the theme in use. */
export function ThemeMenu() {
  const { t } = useTranslation();
  const { theme, resolvedTheme, setTheme } = useTheme();
  return (
    <Dropdown
      aria-label={t("theme.toggle")}
      label={theme === "eva" ? <EvaIcon /> : resolvedTheme === "dark" ? <MoonIcon /> : <SunIcon />}
      options={THEME_CHOICES.map((v) => ({ value: v, label: t(`theme.${v}`) }))}
      value={theme}
      onValueChange={(v) => {
        if (isThemeChoice(v)) setTheme(v);
      }}
    />
  );
}

export interface AppHeaderProps {
  /** The app name; defaults to the `app.name` string. */
  title?: ReactNode;
  /**
   * Renders the app name element with the given class list, for example a router link home.
   * Without it the name is a plain heading-sized span.
   */
  renderTitle?: (props: { className: string; children: ReactNode }) => ReactNode;
  /** Links of the main navigation; the `<nav>` is left out when not given. */
  nav?: ReactNode;
  /** Controls placed at the right, before the language menu (the site's sort menu, FR-8.1). */
  actions?: ReactNode;
}

export function AppHeader({ title, renderTitle, nav, actions }: AppHeaderProps) {
  // The app name and tagline column: the aurora keeps clear of it (AC-12.11 g).
  const textRef = useRef<HTMLDivElement>(null);
  const { t } = useTranslation();
  const name = title ?? t("app.name");
  const titleProps = { className: "shrink-0 text-lg font-semibold", children: name };
  return (
    // `relative isolate overflow-hidden` holds the aurora layer behind the content (AC-12.11).
    <header className="relative isolate overflow-hidden border-b border-border">
      <HeaderAurora textRef={textRef} />
      <div className="mx-auto flex w-full max-w-screen-2xl items-center gap-3 px-4 py-3">
        <div ref={textRef} className="header-text-halo flex min-w-0 flex-col">
          {renderTitle ? renderTitle(titleProps) : <span {...titleProps} />}
          <div data-testid="app-subtitle" className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground sm:text-sm">
            <span className="min-w-0 truncate">{t("app.tagline")}</span>
            <ClawdMascot />
          </div>
        </div>
        {nav === undefined ? null : (
          <nav aria-label={t("nav.label")} className="flex min-w-0 gap-3 text-sm">
            {nav}
          </nav>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {actions}
          <LanguageMenu />
          <ThemeMenu />
        </div>
      </div>
    </header>
  );
}
