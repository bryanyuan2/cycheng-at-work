// The phone's header and its one menu (AC-8.84), part of the shared shell like AppHeader: language
// and theme choices are built here only (AC-12.8). The admin runs on a desktop and does not use them.
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { GroupedMenu, type MenuGroup } from "../components/grouped-menu.tsx";
import { useLanguage } from "../i18n/useLanguage.tsx";
import { LANGUAGES, isLanguage } from "../i18n/languages.ts";
import { useTheme } from "../theme/ThemeProvider.tsx";
import { THEME_CHOICES, isThemeChoice } from "./AppHeader.tsx";
import { MoreIcon } from "./icons.tsx";

export interface ShellMenuProps {
  /** Accessible name of the button. */
  "aria-label": string;
  /** Groups above the language and the theme. */
  before?: MenuGroup[];
  /** Groups below them. */
  after?: MenuGroup[];
}

/** One button that opens the language and theme choices together with the app's own groups. */
export function ShellMenu({ before = [], after = [], ...rest }: ShellMenuProps) {
  const { t } = useTranslation();
  const { lang, setLanguage } = useLanguage();
  const { theme, setTheme } = useTheme();
  const groups: MenuGroup[] = [
    ...before,
    {
      kind: "choice",
      label: t("language.label"),
      options: LANGUAGES.map((l) => ({ value: l, label: t(`language.${l}`) })),
      value: lang,
      onValueChange: (v) => {
        if (isLanguage(v)) void setLanguage(v);
      },
    },
    {
      kind: "choice",
      label: t("theme.toggle"),
      options: THEME_CHOICES.map((v) => ({ value: v, label: t(`theme.${v}`) })),
      value: theme,
      onValueChange: (v) => {
        if (isThemeChoice(v)) setTheme(v);
      },
    },
    ...after,
  ];
  return <GroupedMenu aria-label={rest["aria-label"]} trigger={<MoreIcon className="size-5" />} groups={groups} />;
}

export interface PhoneHeaderProps {
  /** Renders the app name element with the given class list, for example a router link home. */
  renderTitle: (props: { className: string; children: ReactNode }) => ReactNode;
  /** The menu at the right end. */
  menu: ReactNode;
}

/** 56 px high, border included: the app name, cut only when it does not fit, and one menu. */
export function PhoneHeader({ renderTitle, menu }: PhoneHeaderProps) {
  const { t } = useTranslation();
  const titleProps = { className: "min-w-0 flex-1 truncate text-lg font-semibold", children: t("app.name") };
  return (
    <header className="flex h-14 items-center gap-1 border-b border-border pr-1 pl-4">
      {renderTitle(titleProps)}
      {menu}
    </header>
  );
}
