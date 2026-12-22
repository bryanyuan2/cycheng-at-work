/**
 * Content-Disposition of a public download copy (FR-8.2): always `attachment`, with an ASCII
 * `filename` fallback for old clients and the exact original name in `filename*` (RFC 5987/6266).
 */
export function contentDisposition(name: string): string {
  return `attachment; filename="${asciiFallback(name)}"; filename*=UTF-8''${rfc5987Encode(name)}`;
}

/**
 * ASCII-only version of a file name for the quoted `filename` parameter: accents are stripped,
 * and any other character outside printable ASCII, a quote or a backslash becomes "_".
 */
export function asciiFallback(name: string): string {
  const stripped = name.normalize("NFKD").replace(/\p{M}/gu, "");
  let out = "";
  for (const ch of stripped) {
    const code = ch.codePointAt(0) ?? 0;
    out += code >= 0x20 && code <= 0x7e && ch !== '"' && ch !== "\\" ? ch : "_";
  }
  return out === "" ? "download" : out;
}

/** RFC 5987 `value-chars`: UTF-8 percent-encoding of everything except attr-char. */
export function rfc5987Encode(value: string): string {
  return encodeURIComponent(value).replace(/['()*]/g, (c) => `%${(c.codePointAt(0) ?? 0).toString(16).toUpperCase()}`);
}
