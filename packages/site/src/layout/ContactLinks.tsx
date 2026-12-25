import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BriefcaseIcon, LinkedInIcon, cn } from "@gallery/ui";

/** The owner's LinkedIn profile and personal site (owner request, 2026-12-25, AC-8.40). */
export const CONTACT_LINKS = {
  linkedin: "https://www.linkedin.com/in/bryanyuan2/",
  portfolio: "https://bryanyuan2.github.io/",
} as const;

/**
 * Dark pill with light text (owner request, 2026-12-25), so it stands out as an invitation; on the
 * dark theme a light outline keeps it apart from the page, and the EVA theme fills it neon green.
 */
const LINK_CLASS =
  "inline-flex shrink-0 items-center justify-center rounded-full border border-contact-link-border bg-contact-link text-contact-link-foreground shadow-sm transition-colors hover:bg-contact-link-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

/** Hover and keyboard-focus tooltip, styled like the photo calendar's day tooltip (owner request, 2026-12-25). */
const TIP_CLASS =
  "pointer-events-none absolute top-full left-1/2 z-40 mt-1.5 -translate-x-1/2 rounded-md border px-2 py-1 text-xs whitespace-nowrap shadow-md transition-opacity";

/** True when the element got focus from the keyboard (not from a click), where the browser can tell. */
function keyboardFocus(el: Element): boolean {
  try {
    return el.matches(":focus-visible");
  } catch {
    return true;
  }
}

/**
 * "Who is cycheng?" followed by the LinkedIn and personal site links: round, filled icon buttons
 * (owner request, 2026-12-25: icons only, eye-catching), each named for screen readers and opening
 * in a new tab. Desktop only (owner request, 2026-12-25): hidden below the `lg` width.
 */
export function ContactLinks() {
  const { t } = useTranslation();
  // One tooltip at a time (owner request, 2026-12-25): the last button hovered or keyboard-focused.
  const [active, setActive] = useState<string | null>(null);
  const clear = (key: string) => {
    setActive((cur) => (cur === key ? null : cur));
  };
  const items = [
    { key: "linkedin", href: CONTACT_LINKS.linkedin, label: t("site.contact.linkedin"), tip: t("site.contact.linkedinTip"), icon: <LinkedInIcon className="size-5" /> },
    { key: "portfolio", href: CONTACT_LINKS.portfolio, label: t("site.contact.portfolio"), tip: t("site.contact.portfolioTip"), icon: <BriefcaseIcon className="size-5" /> },
  ];
  return (
    <div
      role="group"
      aria-label={t("site.contact.label")}
      data-testid="contact-links"
      className="hidden shrink-0 items-center gap-2 lg:flex"
    >
      <span aria-hidden="true" className="text-sm font-semibold text-foreground">
        {t("site.contact.lead")}
      </span>
      {items.map((item) => (
        <span
          key={item.key}
          className="relative inline-flex"
          onMouseEnter={() => {
            setActive(item.key);
          }}
          onMouseLeave={() => {
            clear(item.key);
          }}
        >
          <a
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={item.label}
            className={cn(LINK_CLASS, "size-10")}
            onFocus={(e) => {
              if (keyboardFocus(e.currentTarget)) setActive(item.key);
            }}
            onBlur={() => {
              clear(item.key);
            }}
          >
            {item.icon}
          </a>
          {/* Same box and colors as the photo calendar's day tooltip; below the button, since the header is at the top. */}
          <span
            aria-hidden="true"
            data-testid="contact-tip"
            data-open={active === item.key ? "true" : "false"}
            className={cn(TIP_CLASS, active === item.key ? "visible opacity-100" : "invisible opacity-0")}
            style={{ background: "var(--tooltip-background)", color: "var(--tooltip-foreground)", borderColor: "var(--tooltip-border)" }}
          >
            {item.tip}
          </span>
        </span>
      ))}
    </div>
  );
}
