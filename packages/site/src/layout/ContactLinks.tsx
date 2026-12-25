import { useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { BriefcaseIcon, LinkedInIcon, cn } from "@gallery/ui";

/** The owner's LinkedIn profile and personal site (owner request, 2026-12-25, AC-8.40). */
export const CONTACT_LINKS = {
  linkedin: "https://www.linkedin.com/in/bryanyuan2/",
  portfolio: "https://bryanyuan2.github.io/",
} as const;

/** Tailwind's `lg` width: from here up the links sit with the menus, below it in their own header row. */
const WIDE_QUERY = "(min-width: 1024px)";

function subscribeWide(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const mq = window.matchMedia(WIDE_QUERY);
  mq.addEventListener("change", onChange);
  return () => {
    mq.removeEventListener("change", onChange);
  };
}

/** True from the `lg` width up; true when the browser cannot tell (wide is the default layout). */
export function useWideLayout(): boolean {
  return useSyncExternalStore(
    subscribeWide,
    () => typeof window.matchMedia !== "function" || window.matchMedia(WIDE_QUERY).matches,
    () => true,
  );
}

/**
 * Dark pill with light text in every theme (owner request, 2026-12-25), so it stands out as an
 * invitation; on dark themes a light outline keeps it apart from the page.
 */
const LINK_CLASS =
  "inline-flex shrink-0 items-center justify-center rounded-full border border-contact-link-border bg-contact-link text-contact-link-foreground shadow-sm transition-colors hover:bg-contact-link-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

/**
 * "Who is cycheng?" followed by the LinkedIn and personal site links: round, filled icon buttons
 * (owner request, 2026-12-25: icons only, eye-catching), each named for screen readers and opening
 * in a new tab. `row` is the version for the header's own row on narrow screens.
 */
export function ContactLinks({ row = false }: { row?: boolean }) {
  const { t } = useTranslation();
  const items = [
    { key: "linkedin", href: CONTACT_LINKS.linkedin, label: t("site.contact.linkedin"), icon: <LinkedInIcon className="size-5" /> },
    { key: "portfolio", href: CONTACT_LINKS.portfolio, label: t("site.contact.portfolio"), icon: <BriefcaseIcon className="size-5" /> },
  ];
  return (
    <div
      role="group"
      aria-label={t("site.contact.label")}
      data-testid="contact-links"
      className={cn("flex shrink-0 items-center gap-2", row && "flex-wrap")}
    >
      <span aria-hidden="true" className="text-sm font-semibold text-foreground">
        {t("site.contact.lead")}
      </span>
      {items.map((item) => (
        <a key={item.key} href={item.href} target="_blank" rel="noopener noreferrer" aria-label={item.label} title={item.label} className={cn(LINK_CLASS, row ? "size-9" : "size-10")}>
          {item.icon}
        </a>
      ))}
    </div>
  );
}
