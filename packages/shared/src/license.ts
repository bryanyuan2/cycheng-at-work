// Creative Commons license codes (FR-14).

export const LICENSES = ["by", "by-sa", "by-nc", "by-nc-sa", "by-nd", "by-nc-nd", "cc0", "arr"] as const;

export type License = (typeof LICENSES)[number];

export const DEFAULT_LICENSE: License = "by-nc-sa";
