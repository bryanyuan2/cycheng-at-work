// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Photo } from "@gallery/shared";
import { md5Bytes } from "@gallery/shared/node";
import type { SaveRequest } from "../../core/index.ts";
import { makePhoto } from "../../test/fixtures.ts";
import { readToken, readUiConfig } from "../boot.ts";
import { fakeApi, renderApp, saveButton, thumbButton, tr, unfold } from "./helpers.tsx";

const ids = [0, 1, 2].map((i) => md5Bytes(`panel-${i}`));
const photos = (): Photo[] =>
  ids.map((id, i) => makePhoto({ id, takenAt: `2024-02-0${1 + i}T10:00:00`, tags: i === 0 ? ["trip", "cat"] : ["cat"] }));

async function lastRequest(api: ReturnType<typeof fakeApi>, user: Awaited<ReturnType<typeof renderApp>>["user"]) {
  await user.click(saveButton("en"));
  await waitFor(() => expect(api.preview).toHaveBeenCalled());
  const req = api.preview.mock.calls.at(-1)?.[0 as never] as unknown as SaveRequest;
  await user.click(screen.getByRole("button", { name: tr("en", "common.cancel") }));
  return req;
}

describe("author name reminder", () => {
  for (const lang of ["en", "zh-TW"] as const) {
    it(`AC-14.9: without creatorName the admin tool reminds the owner to set an author name (${lang})`, async () => {
      await renderApp({ api: fakeApi(photos()), lang, config: { creatorNameSet: false } });
      const status = screen.getByRole("status");
      expect(status).toHaveTextContent(tr(lang, "admin.validation.creatorMissing"));
      expect(status).toHaveTextContent(tr(lang, "admin.creator.hint"));
    });
  }

  it("AC-14.9: with creatorName set there is no reminder, and the page config is read from the injected script", async () => {
    document.head.innerHTML =
      '<meta name="admin-token" content="tok" /><script id="admin-config" type="application/json">{"creatorNameSet":true}</script>';
    expect(readToken(document)).toBe("tok");
    expect(readUiConfig(document)).toEqual({ creatorNameSet: true });
    document.head.innerHTML = "";
    expect(readUiConfig(document)).toEqual({ creatorNameSet: false });
    await renderApp({ api: fakeApi(photos()), lang: "en", config: { creatorNameSet: true } });
    expect(screen.queryByText(tr("en", "admin.validation.creatorMissing"))).toBeNull();
  });
});

describe("panels", () => {
  it("tag management renames, merges, deletes and edits aliases through the core operations", async () => {
    const api = fakeApi(photos(), { travel: ["journey"] });
    const { user } = await renderApp({ api, lang: "en" });
    await user.click(await screen.findByRole("button", { name: tr("en", "admin.sidebar.manage") }));
    const dialog = await screen.findByRole("dialog", { name: tr("en", "admin.tags.manage") });
    const d = within(dialog);
    await user.click(d.getByRole("button", { name: /^trip/ }));
    await user.type(d.getByLabelText(tr("en", "admin.tags.mergeInto")), "travel");
    await user.click(d.getByRole("button", { name: tr("en", "admin.tags.merge") }));
    await user.type(d.getByLabelText(tr("en", "admin.tags.aliasInput", { tag: "travel" })), "voyage");
    await user.click(d.getByRole("button", { name: tr("en", "admin.tags.addAlias") }));
    await user.click(d.getByRole("button", { name: tr("en", "admin.tags.removeAlias", { alias: "journey" }) }));
    await user.click(d.getByRole("button", { name: /^cat/ }));
    await user.type(d.getByLabelText(tr("en", "admin.tags.newName")), "kitty");
    await user.click(d.getByRole("button", { name: tr("en", "admin.tags.rename") }));
    await user.click(d.getByRole("button", { name: /^travel/ }));
    await user.click(d.getByRole("button", { name: tr("en", "admin.tags.delete") }));
    expect(d.getByRole("alert")).toHaveTextContent(tr("en", "admin.tags.confirmDelete", { tag: "travel", count: 1 }));
    await user.click(within(d.getByRole("alert")).getByRole("button", { name: tr("en", "common.confirm") }));
    await user.keyboard("{Escape}");
    const req = await lastRequest(api, user);
    expect(req.photos.map((p) => p.tags)).toEqual([["kitty"], ["kitty"], ["kitty"]]);
    expect(req.aliases).toEqual({});
  });

  it("deleting a photo asks first, and invalid edits show a translated error without changing anything", async () => {
    const api = fakeApi(photos());
    const { user } = await renderApp({ api, lang: "en" });
    await waitFor(() => expect(document.querySelectorAll('[data-testid="thumb"]').length).toBe(3));
    await user.click(thumbButton(ids[0] as string));
    const panel = within(screen.getByRole("complementary"));
    unfold();
    await user.type(panel.getByLabelText(tr("en", "admin.edit.lat")), "95");
    await user.type(panel.getByLabelText(tr("en", "admin.edit.lng")), "10");
    await user.click(panel.getByRole("button", { name: tr("en", "admin.edit.applyPlace") }));
    expect(await screen.findByText(tr("en", "admin.error.invalid-geo"))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: tr("en", "admin.history.undo") })).toBeDisabled();

    await user.click(panel.getByRole("button", { name: tr("en", "admin.photo.delete") }));
    const dialog = await screen.findByRole("dialog", { name: tr("en", "admin.photo.delete") });
    expect(within(dialog).getByText(tr("en", "admin.photo.confirmDelete"))).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: tr("en", "common.delete") }));
    await waitFor(() => expect(document.querySelectorAll('[data-testid="thumb"]').length).toBe(2));
    const req = await lastRequest(api, user);
    expect(req.deleted).toEqual([ids[0]]);
    expect(req.photos.map((p) => p.id)).toEqual(ids.slice(1));
  });

  it("warns before leaving with unsaved changes", async () => {
    const { user } = await renderApp({ api: fakeApi(photos()), lang: "en" });
    await waitFor(() => expect(document.querySelectorAll('[data-testid="thumb"]').length).toBe(3));
    const clean = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);
    await user.click(thumbButton(ids[1] as string));
    unfold();
    await user.click(within(screen.getByRole("complementary")).getByRole("checkbox", { name: tr("en", "admin.edit.public") }));
    expect(screen.getByRole("button", { name: tr("en", "admin.save.saveCount", { count: 1 }) })).toBeInTheDocument();
    const dirty = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });
});
