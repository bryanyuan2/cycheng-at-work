// Splits a stored `takenAt` into the values of the date and time pickers and puts them back together
// (W4.93, AC-7.28). The UTC offset, which the pickers cannot show, is kept. Pure functions.

export interface DateParts {
  /** YYYY-MM-DD, or empty. */
  date: string;
  /** HH:MM:SS, or empty. */
  time: string;
}

const TAKEN_AT = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.\d+)?(Z|[+-]\d{2}:\d{2})?$/;

export function splitTakenAt(takenAt: string): DateParts & { offset: string } {
  const m = TAKEN_AT.exec(takenAt);
  return { date: m?.[1] ?? "", time: m?.[2] ?? "", offset: m?.[3] ?? "" };
}

/** The time picker's value with its seconds: browsers leave out ":00". */
export function fullTime(time: string): string {
  return time.length === 5 ? `${time}:00` : time;
}

/** The new `takenAt`; an empty time counts as midnight. */
export function joinTakenAt({ date, time }: DateParts, offset: string): string {
  return `${date}T${time === "" ? "00:00:00" : fullTime(time)}${offset}`;
}
