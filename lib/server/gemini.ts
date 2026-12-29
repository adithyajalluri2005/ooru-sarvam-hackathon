// Gemini, and think(): the one door to whichever AI runs the conversation.
import { mainThinker, models, timeouts } from '../settings.ts';
import { OutsideError, type Ask } from './outside.ts';
import { askSarvam } from './sarvam.ts';

export async function askGemini({ system, user, shape, temperature }: Ask, timeoutMs: number, model: string = models.gemini): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new OutsideError('gemini', 'the key is missing');
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: {
        temperature,
        responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema: shape } },
        thinkingConfig: { thinkingLevel: model === models.geminiBackup ? 'minimal' : 'low' },
      },
    }),
  });
  if (!response.ok) throw new OutsideError('gemini', `${model} answered ${response.status}`, response.status);
  const result = (await response.json()) as { candidates?: { content?: { parts?: { text?: unknown }[] } }[] };
  const text = (result.candidates?.[0]?.content?.parts ?? []).map((one) => (typeof one.text === 'string' ? one.text : '')).join('');
  if (!text) throw new OutsideError('gemini', 'the answer was empty');
  return text;
}

type Thinker = (ask: Ask, timeoutMs: number) => Promise<string>;
const askGeminiBackup: Thinker = (ask, timeoutMs) => askGemini(ask, timeoutMs, models.geminiBackup);

/** The extra calls and the time that all the asks in one turn share. */
export type Allowance = { extraCalls: number; endsAt: number };
export const newAllowance = (): Allowance => ({ extraCalls: 2, endsAt: Date.now() + timeouts.turnMs });

/** An answer that isn't JSON, or isn't in the shape we asked for. */
class BrokenAnswer extends Error {}

/** True when the work is still going after this long. */
async function isSlow(work: Promise<unknown>, ms: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const alarm = new Promise<boolean>((resolve) => { timer = setTimeout(() => resolve(true), ms); });
  const answer = await Promise.race([work.then(() => false, () => false), alarm]);
  clearTimeout(timer);
  return answer;
}

/**
 * Asks the AI and returns a checked answer. `read` returns null when the answer can't be used.
 * A broken answer is asked for once more. After that, or when the service is down, the backup gets one try.
 * When an answer takes more than half its time, the backup is asked as well and the first good answer counts.
 */
export async function think<Answer>(ask: Ask, read: (answer: unknown) => Answer | null, allowance: Allowance): Promise<Answer> {
  const [main, backup]: [Thinker, Thinker] = mainThinker === 'sarvam' ? [askSarvam, askGeminiBackup] : [askGemini, askSarvam];
  const longestMs = ask.timeoutMs ?? timeouts.thinkMs;
  const attempt = async (thinker: Thinker) => {
    const timeLeftMs = allowance.endsAt - Date.now();
    if (timeLeftMs < 500) throw new Error('No time left for another try');
    const text = await thinker(ask, Math.min(longestMs, timeLeftMs));
    try {
      const answer = read(JSON.parse(text));
      if (answer !== null) return answer;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
    throw new BrokenAnswer(`${ask.name}: the answer had the wrong shape`);
  };
  const tries = [main];
  for (let index = 0; ; index++) {
    try {
      const thinker = tries[index] ?? backup;
      const work = attempt(thinker);
      if (thinker === backup || !(await isSlow(work, longestMs / 2)) || allowance.extraCalls < 1) return await work;
      allowance.extraCalls--;
      tries[index] = backup;
      console.warn(`think: ${ask.name} is slow, so the backup is asked too`);
      return await Promise.any([work, attempt(backup)]);
    } catch (error) {
      console.warn(`think: ${error instanceof Error ? error.message : 'failed'}`);
      const isLastTry = tries[index] === backup;
      if (isLastTry || allowance.extraCalls < 1) throw error;
      allowance.extraCalls--;
      tries.push(error instanceof BrokenAnswer && index === 0 ? main : backup);
    }
  }
}
