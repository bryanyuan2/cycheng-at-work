import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../components/button.tsx";
import { Checkbox } from "../components/checkbox.tsx";
import { Dialog } from "../components/dialog.tsx";
import { Dropdown } from "../components/dropdown.tsx";
import { Input } from "../components/input.tsx";
import { PhotoFrame } from "../components/photo-frame.tsx";
import { SidePanel } from "../components/side-panel.tsx";
import { TagChip } from "../components/tag-chip.tsx";
import { ThumbnailCard } from "../components/thumbnail-card.tsx";
import { Toast, ToastProvider } from "../components/toast.tsx";
import { LANGUAGES, formatDate, formatNumber } from "../i18n/index.ts";
import { useLanguage } from "../i18n/useLanguage.tsx";
import { useTheme, type ThemeChoice } from "../theme/ThemeProvider.tsx";

const THEMES: ThemeChoice[] = ["system", "light", "dark", "eva"];
const SAMPLE = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='300' height='200'><rect width='300' height='200' fill='%23888'/></svg>";

/** Template page: confirm the layout here before applying it to the real features. */
export function Showcase() {
  const { t } = useTranslation();
  const { lang, setLanguage } = useLanguage();
  const { theme, setTheme } = useTheme();
  const [dialog, setDialog] = useState(false);
  const [panel, setPanel] = useState(false);
  const [toast, setToast] = useState(false);
  const [checked, setChecked] = useState(false);
  const [selected, setSelected] = useState(true);
  const [sort, setSort] = useState("newest");
  const sortOptions = ["newest", "oldest", "recentlyAdded"].map((v) => ({ value: v, label: t(`gallery.sort.${v}`) }));
  const date = formatDate("2025-11-12T23:30:00-05:00", lang);

  return (
    <ToastProvider>
      <main className="min-h-screen bg-background p-4 text-foreground">
        <h1 className="text-lg font-semibold">{t("ui.showcase.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("ui.showcase.themeNote")}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-sm">{t("language.label")}</span>
          {LANGUAGES.map((l) => (
            <TagChip
              key={l}
              label={t(`language.${l}`)}
              selected={lang === l}
              onClick={() => {
                void setLanguage(l);
              }}
            />
          ))}
          {THEMES.map((th) => (
            <TagChip
              key={th}
              label={t(`theme.${th}`)}
              selected={theme === th}
              onClick={() => {
                setTheme(th);
              }}
            />
          ))}
        </div>
        <div className="mt-4 flex gap-2 overflow-x-auto">
          <TagChip label={t("gallery.filter.all")} count={5000} selected={selected} onClick={() => { setSelected(!selected); }} />
          <TagChip label={t("gallery.filter.more")} count={12} />
          <Dropdown label={t("gallery.sort.label")} aria-label={t("gallery.sort.label")} options={sortOptions} value={sort} onValueChange={setSort} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button onClick={() => { setDialog(true); }}>{t("ui.showcase.openDialog")}</Button>
          <Button variant="outline" onClick={() => { setPanel(true); }}>{t("ui.showcase.openPanel")}</Button>
          <Button variant="destructive" onClick={() => { setToast(true); }}>{t("ui.showcase.showToast")}</Button>
          <Input className="max-w-xs" placeholder={t("ui.showcase.inputPlaceholder")} aria-label={t("common.search")} />
          <Checkbox checked={checked} onCheckedChange={setChecked} label={t("ui.showcase.checkbox")} />
        </div>
        <p className="mt-4 text-sm">{t("gallery.result", { count: 1 })} · {t("gallery.result", { count: 2 })} · {formatNumber(5000, lang)} · {date}</p>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          <ThumbnailCard src={SAMPLE} alt={t("ui.showcase.sample")} width={300} height={200} title={t("ui.showcase.sample")} subtitle={date} />
        </div>
        <PhotoFrame src={SAMPLE} alt={t("ui.showcase.sample")} width={300} height={200} details={<p className="text-sm">{date}</p>} />
        <Dialog open={dialog} onOpenChange={setDialog} title={t("ui.showcase.dialogTitle")} description={t("ui.showcase.dialogBody")} />
        <SidePanel open={panel} onOpenChange={setPanel} title={t("ui.showcase.panelTitle")} />
        <Toast open={toast} onOpenChange={setToast} title={t("ui.showcase.toastTitle")} />
      </main>
    </ToastProvider>
  );
}
