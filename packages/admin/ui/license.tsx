// License labels for the admin dropdowns. Short names are never translated (FR-14).

import type { License } from "@gallery/shared";

const SEPARATOR = " · ";

export const LICENSE_SHORT_NAMES: Record<License, string> = {
  by: "CC BY 4.0",
  "by-sa": "CC BY-SA 4.0",
  "by-nc": "CC BY-NC 4.0",
  "by-nc-sa": "CC BY-NC-SA 4.0",
  "by-nd": "CC BY-ND 4.0",
  "by-nc-nd": "CC BY-NC-ND 4.0",
  cc0: "CC0 1.0",
  arr: "",
};

/** "CC BY 4.0 · full name" for CC licenses; just the full name for all rights reserved. */
export function licenseLabel(license: License, fullName: string): string {
  const short = LICENSE_SHORT_NAMES[license];
  return short === "" ? fullName : `${short}${SEPARATOR}${fullName}`;
}

/** The same label with the untranslated short name and the translated full name as separate text. */
export function LicenseText({ license, fullName }: { license: License; fullName: string }) {
  const short = LICENSE_SHORT_NAMES[license];
  if (short === "") return <span>{fullName}</span>;
  return (
    <span>
      <span>{short}</span>
      <span aria-hidden="true">{SEPARATOR}</span>
      <span>{fullName}</span>
    </span>
  );
}
