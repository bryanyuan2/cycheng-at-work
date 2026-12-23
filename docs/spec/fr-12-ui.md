# FR-12 UI template and design system (P0)

> Priority: P0 · Milestone: M3 · Depends on: FR-13 · Main directory: ui

**Requirements**

- The public site (site) and the admin tool (admin) both build their UI with Tailwind CSS.
- Component library: shadcn/ui (owner decision, open question #11). Its component source is copied into the ui package and built on Radix primitives, which provide keyboard operation and dialog focus management; styling uses the ui package's design tokens.
- A shared ui package holds the Tailwind design tokens (color, type, spacing, radius) and reusable React components for admin and site.
- Components include at least: button, input, tag chip, dropdown, dialog, checkbox, toast, thumbnail card, side panel, photo page frame, app header, language menu, theme menu and the EXIF and shooting summary formatters, plus the per-field shooting formatters they are built from (W4.3). The photo page frame can show a blurred placeholder image until the main image has loaded (W4.5).
- Light and dark themes, following the system setting by default and kept in sync with the comment area (Giscus) theme. Both apps offer the same theme menu (系統設置 / System, 亮色 / Light, 暗色 / Dark; the first item was 跟隨系統 / Follow system before W4.1) in the header, and the choice is remembered.
- Tag chips look the same size selected and unselected: selection is shown by the filled color and a check icon only, with no underline, and the chip's height does not change when it is selected (its width may grow by the icon) (W4.1).
- The ui package also provides a left arrow icon for return buttons, the map color tokens (a near-black base, an orange-red marker and amber accents for the dark map of FR-8, defined for the dark theme in `tokens.css`), and lets each app choose the locale key of its browser tab title (the site `app.name`, the admin `admin.title`) (W4.1).
- One app shell for both apps, based on the site's current header: the ui package provides the header (app name, navigation or toolbar slot, language menu and theme menu) and the icons it uses, keeping the site header's look (centered `max-w-screen-2xl` container, padding, app name, icon menus with the language name hidden on phones); site and admin both render it, so the admin looks like the same site and gains the theme menu, including dark mode.
- Responsive layout covering phone, tablet and desktop widths.
- Accessibility: keyboard operable, clear focus styles, dialogs that manage focus correctly, images with alt text.
- Layouts are confirmed on template pages first, then applied to the real features: thumbnail wall, single photo page, filter panel, and the admin tool's batch edit panel.
- Production builds remove unused styles to keep the CSS small.

**Acceptance criteria**

- AC-12.1: Buttons, inputs, tag chips and other base components in admin and site come from the same ui package and look the same: no file under `packages/site/src` or `packages/admin/ui` defines its own button, input, tag chip, dropdown, dialog, checkbox, toast, thumbnail card or side panel (static check), and a rendered button has the same class list in both apps.
- AC-12.2: Changing one design token (for example the primary color) changes both apps: both import `@gallery/ui/styles/tokens.css` and use no color literals of their own, and building each app with a changed `--color-primary` changes the built CSS of both.
- AC-12.3: Both light and dark themes are readable, with text contrast meeting WCAG AA.
- AC-12.4: At phone (about 375 px wide), tablet and desktop widths, the thumbnail wall and edit panel layouts do not break and show no horizontal scrollbar.
- AC-12.5: With the keyboard alone one can open a photo, go to the previous and next photo, return to the thumbnail wall, and add a tag to selected photos: on the site Enter opens the focused thumbnail, Left and Right go to the previous and next photo, Escape returns to the wall with the earlier filters; in admin T focuses the tag input of the selection and Enter adds the tag.
- AC-12.6: The site's production CSS is at most 50 KB gzipped: after `vite build` of `packages/site`, every `*.css` in `dist/assets` gzipped with `node:zlib` totals at most 51,200 bytes.
- AC-12.7: In both site and admin the header has a theme menu with system, light and dark, labelled 系統設置, 亮色, 暗色 in zh-TW and System, Light, Dark in en; choosing one applies it at once (the `dark` class on `<html>` follows it), and after a reload the choice is kept (stored under `THEME_STORAGE_KEY`); with "system" the theme follows `prefers-color-scheme`.
- AC-12.8: Site and admin render the same header component, language menu and theme menu from `@gallery/ui`, and no file under `packages/site/src` or `packages/admin/ui` defines its own header, language menu, theme menu or their icons (static check). The site's header keeps its look: its rendered DOM structure and class lists equal the committed snapshot (first rendered from the unmoved header and committed before the move; replaced in W4.2 by a snapshot of the same header without the navigation, committed as the first change of `w4.2-site`), and the admin header's outer element and container class lists equal the site header's in that committed snapshot.
- AC-12.9: A selected `TagChip` has no `underline` class and has the check icon; selected and unselected chips share the same height-defining classes (fixed height and line height), and the check icon is no taller than the text line. Measured in a browser (Playwright, site and admin, zh-TW and en, phone and desktop widths), a chip's rendered height is the same before and after it is selected.
- AC-12.10: The i18n setup of `@gallery/ui` takes the locale key of the document title, defaulting to `app.name`: with a given key, `document.title` is that key's text in the current language at start and after every language switch, and with none it stays `app.name` as before. The ui package exports a left arrow icon, and `tokens.css` defines the map color tokens for the dark theme, used through CSS variables (no color literal outside `tokens.css`, AC-12.2).
