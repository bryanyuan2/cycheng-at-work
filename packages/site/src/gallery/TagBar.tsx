import { useRef, type KeyboardEvent } from "react";
import { effectiveFeaturedTags, type GalleryIndex } from "@gallery/shared";
import { Dropdown, TagChip, formatNumber, useLanguage, useTranslation } from "@gallery/ui";
import { CheckIcon } from "../layout/icons.tsx";

export interface TagBarProps {
  index: Pick<GalleryIndex, "tags" | "featuredTags" | "featuredLimit">;
  selected: readonly string[];
  onChange: (tags: string[]) => void;
}

/**
 * "All", the featured tags with their counts (from index.json, all years), selected tags that
 * are not featured, and a "More" menu with the rest. Left and Right move focus between items.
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
    onChange(selected.includes(tag) ? selected.filter((s) => s !== tag) : [...selected, tag]);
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
      className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-1 [scrollbar-width:thin]"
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
      {more.length > 0 ? (
        <Dropdown
          className="h-8 shrink-0 rounded-full"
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
