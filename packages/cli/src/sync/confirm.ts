import { createInterface } from "node:readline/promises";

/** y/N prompt on the terminal; only "y" or "yes" (any case) counts as yes. */
export async function terminalConfirm(question: string): Promise<boolean> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(question);
    return isYes(answer);
  } finally {
    rl.close();
  }
}

export function isYes(answer: string): boolean {
  return /^y(es)?$/i.test(answer.trim());
}
