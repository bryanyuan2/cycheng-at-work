import { useRef, type KeyboardEvent } from "react";
import { effectiveFeaturedTags, type GalleryIndex } from "@gallery/shared";
import { CheckIcon, Dropdown, TagChip, formatNumber, useLanguage, useTranslation } from "@gallery/ui";

export interface TagBarProps {
  index: Pick<GalleryIndex, "tags" | "featuredTags" | "featuredLimit">;
  selected: readonly string[];
  onChange: (tags: string[]) => void;
}

/**
 * "All", the featured tags with their counts (from index.json, all years), the selected tag when
 * it is not featured, and a "More" menu with the rest. One tag is selected at a time, like the
 * year row; choosing the selected tag again clears it. The chips wrap from the `md` width up and
 * scroll on one line on phones; "More" stays at the far right, outside the chips' strip
 * (owner decision of 2026-12-25). Left and Right move focus between items.
 */
export function TagBar({ index, selected, onChange }: TagBarProps) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const ref = useRef<HTMLDivElement>(null);
  const featured = effectiveFeaturedTags(index);
  const counts = new Map(index.tags.map((x) => [x.name, x.count]));
  const shown = [...featured, ...selected.filter((s) => !featured.includes(s))];
  const more = index.tags.filter((x) => !shown.includes(x.name));

  const toggle = (tag: string) => {
    onChange(selected.includes(tag) ? [] : [tag]);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const items = [...(ref.current?.querySelectorAll<HTMLElement>("button") ?? [])];
    const at = items.findIndex((el) => el === document.activeElement);
    if (at < 0) return;
    e.preventDefault();
    const next = items[(at + (e.key === "ArrowRight" ? 1 : items.length - 1)) % items.length];
    next?.focus();
    next?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label={t("gallery.filter.label")}
      onKeyDown={onKeyDown}
      className="flex min-w-0 flex-1 items-start gap-2"
    >
      <div
        data-testid="tag-strip"
        className="flex min-w-0 flex-1 flex-nowrap items-center gap-2 overflow-x-scroll py-1 [scrollbar-width:thin] md:flex-wrap md:overflow-x-visible"
      >
        <TagChip
          label={t("gallery.filter.all")}
          selected={selected.length === 0}
          icon={<CheckIcon />}
          onClick={() => {
            onChange([]);
          }}
        />
        {shown.map((tag) => (
          <TagChip
            key={tag}
            label={tag}
            count={counts.get(tag)}
            selected={selected.includes(tag)}
            icon={<CheckIcon />}
            onClick={() => {
              toggle(tag);
            }}
          />
        ))}
      </div>
      {more.length > 0 ? (
        <Dropdown
          className="mt-1 h-8 shrink-0 rounded-full"
          aria-label={t("gallery.filter.more")}
          label={t("gallery.filter.more")}
          options={more.map((x) => ({ value: x.name, label: `${x.name} (${formatNumber(x.count, lang)})` }))}
          value=""
          onValueChange={toggle}
        />
      ) : null}
    </div>
  );
}
