// @vitest-environment node
import { describe, expect, it } from "vitest";
import zhTW from "../../../../locales/zh-TW.json";
import { homeHtml, homeMetaFromLocale } from "../../src/features/seo/home-meta.ts";
import { sharePageHtml } from "../../src/features/share-preview/preview.ts";
import { makePhoto, photoId } from "../fixtures.ts";

const INDEX_HTML = '<!doctype html>\n<html lang="zh-TW">\n  <head>\n    <meta charset="UTF-8" />\n    <title></title>\n  </head>\n  <body></body>\n</html>\n';
const ROBOTS = '<meta name="robots" content="noai, noimageai" />';
const meta = homeMetaFromLocale(zhTW);

const head = (html: string) => html.slice(html.indexOf("<head>"), html.indexOf("</head>"));
const count = (html: string, part: string) => html.split(part).length - 1;
const esc = (value: string) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

describe("home page metadata", () => {
  it("AC-8.71: the home page has title, description, Open Graph, canonical and robots tags from the zh-TW locale", () => {
    const html = homeHtml(INDEX_HTML, { ...meta, siteUrl: "https://user.example.test", base: "/gallery/" });
    const h = head(html);
    expect(h).toContain(`<title>${esc(zhTW.app.name)}</title>`);
    expect(h).toContain(`<meta name="description" content="${esc(zhTW.app.tagline)}" />`);
    expect(h).toContain(`<meta property="og:description" content="${esc(zhTW.app.tagline)}" />`);
    expect(h).toContain(`<meta property="og:title" content="${esc(zhTW.app.name)}" />`);
    expect(h).toContain(`<meta property="og:site_name" content="${esc(zhTW.app.name)}" />`);
    expect(h).toContain('<meta property="og:type" content="website" />');
    expect(h).toContain('<meta property="og:locale" content="zh_TW" />');
    expect(h).toContain('<meta name="twitter:card" content="summary" />');
    expect(h).toContain('<link rel="canonical" href="https://user.example.test/gallery/" />');
    expect(h).toContain('<meta property="og:url" content="https://user.example.test/gallery/" />');
    expect(html).not.toContain("og:image");
    expect(count(html, ROBOTS)).toBe(1);
    expect(count(h, ROBOTS)).toBe(1);
  });

  it("AC-8.71: without a site URL there is no canonical and no og:url, and the rest is the same", () => {
    const html = homeHtml(INDEX_HTML, { ...meta, siteUrl: "", base: "/" });
    expect(html).not.toContain("canonical");
    expect(html).not.toContain("og:url");
    expect(html).toContain(`<meta name="description" content="${esc(zhTW.app.tagline)}" />`);
    expect(html).toContain(`<title>${esc(zhTW.app.name)}</title>`);
    expect(count(html, ROBOTS)).toBe(1);
  });

  it("AC-8.71: a photo share page keeps the robots tag and drops the home page's description, canonical and Open Graph tags", () => {
    const home = homeHtml(INDEX_HTML, { ...meta, siteUrl: "https://user.example.test", base: "/gallery/" });
    const photo = makePhoto({ id: photoId("p"), title: "Sea" });
    const page = sharePageHtml(home, photo, { siteUrl: "https://user.example.test", cdnUrl: "https://cdn.example.test", base: "/gallery/" });
    expect(count(page, ROBOTS)).toBe(1);
    expect(page).not.toContain('name="description"');
    expect(page).not.toContain("canonical");
    expect(page).not.toContain("og:description");
    expect(page).not.toContain("og:site_name");
    expect(page).not.toContain('content="https://user.example.test/gallery/"');
    expect(count(page, 'property="og:title"')).toBe(1);
    expect(page).toContain('<meta property="og:title" content="Sea" />');
    expect(page).toContain(`<meta property="og:url" content="https://user.example.test/gallery/photo/${photo.id}/" />`);
  });

  it("AC-8.71: text is escaped and the transform is idempotent", () => {
    const once = homeHtml(INDEX_HTML, { title: 'A "b" <c>', description: "x & y", siteUrl: "", base: "/" });
    expect(once).toContain("<title>A &quot;b&quot; &lt;c&gt;</title>");
    expect(once).toContain('content="x &amp; y"');
    const twice = homeHtml(once, { title: 'A "b" <c>', description: "x & y", siteUrl: "", base: "/" });
    expect(twice).toBe(once);
  });
});
