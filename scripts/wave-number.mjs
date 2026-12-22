// Wave numbers are integers or one decimal step for a follow-up wave inserted between two
// waves (for example 3.1 runs after 3 and before 4). Task files are named `w<wave>-<name>.md`
// and declare `> Wave: <wave>`.

const WAVE = String.raw`\d+(?:\.\d+)?`;

/** Parses a wave given on the command line; NaN when it is not a wave number. */
export function parseWave(value) {
  return typeof value === "string" && new RegExp(`^${WAVE}$`).test(value) ? Number(value) : Number.NaN;
}

/** Whether a name looks like a task name (`w3-site`, `w3.1-ui`). */
export function isTaskName(name) {
  return new RegExp(`^w${WAVE}-`).test(name);
}

/** The wave of a task name; 99 (later than any wave) when the name has none, as for `w5-verify`-less owners. */
export function waveOfTask(name) {
  const m = name.trim().match(new RegExp(`^w(${WAVE})-`));
  return m ? Number(m[1]) : 99;
}

/** The wave a task file declares in its `> Wave: N` line, or undefined. */
export function waveOfTaskFile(text) {
  const m = text.match(new RegExp(`^> Wave: (${WAVE})\\b`, "m"));
  return m ? Number(m[1]) : undefined;
}
