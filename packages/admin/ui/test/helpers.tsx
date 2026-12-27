// Rendering helpers for admin UI tests.

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import type { Language } from "@gallery/ui";
import { configSchema } from "@gallery/shared";
import type { Aliases, Photo } from "@gallery/shared";
import { createServer } from "../../server/index.ts";
import type { AdminServer } from "../../server/index.ts";
import { App } from "../App.tsx";
import { AdminProviders } from "../Providers.tsx";
import { createApi } from "../api.ts";
import type { AdminApi, LoadedData } from "../api.ts";
import type { UiConfig } from "../boot.ts";
import zh from "../../../../locales/zh-TW.json";
import en from "../../../../locales/en.json";

export const bundles = { "zh-TW": zh, en } as Record<Language, Record<string, unknown>>;

export interface RenderOptions {
  api: AdminApi;
  lang?: Language;
  config?: UiConfig;
  cdnBase?: string;
  placeholder?: boolean;
  /** Keep the filter the tool opens with (Unfiled, AC-7.21). By default the test starts on All photos. */
  initialFilter?: boolean;
}

export async function renderApp({
  api,
  lang = "zh-TW",
  config = { creatorNameSet: true },
  cdnBase,
  placeholder,
  initialFilter = false,
}: RenderOptions) {
  window.history.replaceState(null, "", `/?lang=${lang}`);
  const user = userEvent.setup();
  const utils = render(
    <AdminProviders resources={bundles}>
      <App api={api} config={config} cdnBase={cdnBase} placeholder={placeholder} />
    </AdminProviders>,
  );
  await screen.findByRole("toolbar", { name: tr(lang, "admin.toolbar.label") });
  if (!initialFilter) {
    await screen.findByRole("navigation", { name: tr(lang, "admin.sidebar.label") });
    await user.click(entry(sidebar(lang), tr(lang, "admin.sidebar.all")));
  }
  return { user, ...utils };
}

/** An API that serves fixed data; preview and save are spies. */
export function fakeApi(photos: Photo[], aliases: Aliases = {}, commonTags: string[] = []) {
  const data: LoadedData = { revision: "rev-1", photos, aliases, commonTags, config: configSchema.parse({}) };
  const api = {
    load: vi.fn(() => Promise.resolve(data)),
    preview: vi.fn(() => Promise.resolve({ files: [], photos: [], aliases: [], commonTags: [], index: [], ledger: [] })),
    save: vi.fn(() => Promise.reject(new Error("not used"))),
  };
  return api satisfies AdminApi;
}

/** A real admin server on a temp data dir, and an API client for it. */
export async function realApi(dataDir: string): Promise<{ server: AdminServer; api: AdminApi }> {
  const server = createServer({ dataDir, token: "test-token" });
  const url = await server.listen();
  return { server, api: createApi({ token: server.token, baseUrl: url }) };
}

/** Locale lookup for assertions, in the same language as the screen. */
export function tr(lang: Language, key: string, vars: Record<string, string | number> = {}): string {
  const bundle: Record<string, unknown> = bundles[lang];
  const count = vars.count;
  const plural = typeof count === "number" ? (lang === "en" && count === 1 ? "_one" : "_other") : "";
  const lookup = (k: string) =>
    k.split(".").reduce<unknown>((o, part) => (o !== null && typeof o === "object" ? (o as Record<string, unknown>)[part] : undefined), bundle);
  const raw = lookup(`${key}${plural}`) ?? lookup(key);
  if (typeof raw !== "string") throw new Error(`missing locale key ${key}`);
  return raw.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(vars[name] ?? ""));
}

/** The thumbnail cell of a photo. */
export function thumbOf(id: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(`[data-testid="thumb"][data-id="${id}"]`);
  if (!el) throw new Error(`thumb ${id} not rendered`);
  return el;
}

/** The clickable button inside a thumbnail cell. */
export function thumbButton(id: string): HTMLElement {
  const button = thumbOf(id).querySelector("button");
  if (!button) throw new Error(`thumb ${id} has no button`);
  return button;
}

/** The filter sidebar. `hidden: true`: an open dialog hides the page behind it from the accessibility tree. */
export const sidebar = (lang: Language): HTMLElement => screen.getByRole("navigation", { name: tr(lang, "admin.sidebar.label"), hidden: true });

/** A named group of the sidebar, for example `admin.commonTags.title`. */
export const sidebarGroup = (lang: Language, key: string): HTMLElement =>
  within(sidebar(lang)).getByRole("group", { name: tr(lang, key), hidden: true });

/** The filter entries of a sidebar group or of the whole sidebar (its other buttons carry no aria-pressed). */
export const entriesIn = (el: HTMLElement): HTMLElement[] => [...el.querySelectorAll<HTMLElement>("button[aria-pressed]")];

/** One filter entry by its label. */
export function entry(el: HTMLElement, label: string): HTMLElement {
  const found = entriesIn(el).filter((b) => b.firstElementChild?.textContent === label);
  if (found.length !== 1 || !found[0]) throw new Error(`${found.length} sidebar entries named ${label}`);
  return found[0];
}

/** The header's save button; its name carries the number of changed photos. */
export const saveButton = (lang: Language): HTMLElement =>
  within(screen.getByRole("toolbar", { name: tr(lang, "admin.toolbar.label") })).getByRole("button", {
    name: lang === "en" ? /^Save/ : /^儲存/,
  });

/** Opens every folded row on the page. */
export function unfold(): void {
  for (const el of document.querySelectorAll("details")) el.open = true;
}

/** Sets the date and time pickers, moving from one to the next, then leaves them, as choosing values in the browser does. */
export function pick(...values: [field: HTMLElement, value: string][]): void {
  act(() => {
    for (const [field, value] of values) {
      field.focus();
      fireEvent.change(field, { target: { value } });
    }
    values.at(-1)?.[0].blur();
  });
}
