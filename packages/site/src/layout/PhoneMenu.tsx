import { useSearchParams } from "react-router";
import { BriefcaseIcon, LinkedInIcon, ShellMenu, useTranslation, type MenuGroup } from "@gallery/ui";
import { SORTS, isSort, parseFilters, serializeFilters } from "../gallery/filters.ts";
import { sortLabel } from "../gallery/labels.ts";
import { CONTACT_LINKS } from "./contact.ts";

/**
 * The phone's one menu (AC-8.84): on the wall the sort, which it reads and writes in the URL like
 * the filter row does, then the language, the theme and the owner's contact links.
 */
export function PhoneMenu({ withSort = false }: { withSort?: boolean }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const filters = parseFilters(params);
  const sort: MenuGroup = {
    kind: "choice",
    label: t("gallery.sort.label"),
    options: SORTS.map((s) => ({ value: s, label: sortLabel(t, s) })),
    value: filters.sort,
    onValueChange: (v) => {
      if (isSort(v)) setParams(serializeFilters({ ...filters, sort: v }, params), { replace: true });
    },
  };
  const contact: MenuGroup = {
    kind: "links",
    label: t("site.contact.lead"),
    links: [
      { href: CONTACT_LINKS.linkedin, label: t("site.contact.linkedin"), icon: <LinkedInIcon /> },
      { href: CONTACT_LINKS.portfolio, label: t("site.contact.portfolio"), icon: <BriefcaseIcon /> },
    ],
  };
  return <ShellMenu aria-label={t("site.menu")} before={withSort ? [sort] : []} after={[contact]} />;
}
