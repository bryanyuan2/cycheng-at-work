// Error codes are stable identifiers; the UI maps them to locale keys. Messages are for logs only.

export type EditErrorCode =
  | "unknown-photo"
  | "empty-tag"
  | "invalid-taken-at"
  | "invalid-license"
  | "invalid-geo"
  | "invalid-aliases"
  | "alias-is-tag";

/** An edit that cannot be applied. The state is left unchanged. */
export class EditError extends Error {
  readonly code: EditErrorCode;
  constructor(code: EditErrorCode, message: string) {
    super(message);
    this.name = "EditError";
    this.code = code;
  }
}

export type SaveErrorCode = "conflict" | "invalid-request" | "unknown-photo" | "missing-photo";

/** A save request that cannot be applied. Nothing is written. */
export class SaveError extends Error {
  readonly code: SaveErrorCode;
  constructor(code: SaveErrorCode, message: string) {
    super(message);
    this.name = "SaveError";
    this.code = code;
  }
}
