// Configuration checks for the download path (real checks against AWS happen in w5-verify).
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { asciiFallback, contentDisposition, rfc5987Encode } from "../src/sync/content-disposition.ts";
import { DOWNLOAD_CACHE_CONTROL } from "../src/sync/store.ts";
import { isYes } from "../src/sync/confirm.ts";

const awsDir = resolve(dirname(fileURLToPath(import.meta.url)), "../aws");

describe("Content-Disposition of download copies", () => {
  it("AC-8.25: always attachment, with an ASCII fallback and the exact UTF-8 name per RFC 5987", () => {
    expect(contentDisposition("DSCF0001.JPG")).toBe(`attachment; filename="DSCF0001.JPG"; filename*=UTF-8''DSCF0001.JPG`);
    expect(contentDisposition("Café d'été.jpg")).toBe(`attachment; filename="Cafe d'ete.jpg"; filename*=UTF-8''Caf%C3%A9%20d%27%C3%A9t%C3%A9.jpg`);
    expect(asciiFallback('a"b\\c\u0001.heic')).toBe("a_b_c_.heic");
    expect(asciiFallback("")).toBe("download");
    // RFC 5987 attr-char only: the encoded value never holds quote, parenthesis or asterisk.
    expect(rfc5987Encode("x*(1)'.jpg")).toBe("x%2A%281%29%27.jpg");
    expect(decodeURIComponent(rfc5987Encode("台北 夜景.JPG"))).toBe("台北 夜景.JPG");
    expect(contentDisposition("台北 夜景.JPG")).toMatch(/^[\x20-\x7e]+$/);
  });

  it("AC-8.27: download copies get the 5-minute cache, so a revoked download stops within 5 minutes", () => {
    const maxAge = /max-age=(\d+)/.exec(DOWNLOAD_CACHE_CONTROL)?.[1];
    expect(Number(maxAge)).toBeLessThanOrEqual(300);
    expect(DOWNLOAD_CACHE_CONTROL).not.toContain("immutable");
  });
});

describe("AWS configuration templates", () => {
  it("AC-8.26: the bucket policy grants downloads/ and never originals/", () => {
    const policy = JSON.parse(readFileSync(join(awsDir, "bucket-policy.template.json"), "utf8")) as {
      Statement: { Effect: string; Resource: string[] | string }[];
    };
    const granted = policy.Statement.filter((s) => s.Effect === "Allow").flatMap((s) => (Array.isArray(s.Resource) ? s.Resource : [s.Resource]));
    expect(granted.some((r) => r.endsWith("/downloads/*"))).toBe(true);
    expect(granted.filter((r) => r.includes("originals"))).toEqual([]);
    expect(granted.filter((r) => /\/\*$/.test(r) && !/\/(thumb|medium|large|downloads)\/\*$/.test(r))).toEqual([]);
  });

  it("AC-6.7: v1 sets no CORS configuration (images are <img> and downloads are attachment links)", () => {
    for (const name of readdirSync(awsDir)) {
      const text = readFileSync(join(awsDir, name), "utf8");
      if (name.endsWith(".json")) expect(text, name).not.toMatch(/CORS|AllowedOrigin|Access-Control/i);
    }
    expect(readdirSync(awsDir).filter((n) => /cors/i.test(n))).toEqual([]);
  });
});

describe("deletion prompt", () => {
  it("AC-15.11: only y or yes counts as yes; the default is no", () => {
    for (const answer of ["y", "Y", "yes", " YES "]) expect(isYes(answer)).toBe(true);
    for (const answer of ["", "n", "no", "maybe", "yy"]) expect(isYes(answer)).toBe(false);
  });
});
