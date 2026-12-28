// Reads what the AI sent back. Nothing from an AI is used before it has been through here.
import type { Line } from '../course.ts';
import { isMalayalamScript, toManglish } from '../manglish.ts';
import { verdicts } from '../patience.ts';
import { likeness } from '../similar.ts';
import type { ReplyAnswer } from '../talkTypes.ts';

export const text = { type: 'string' };
export const shapeOf = (properties: Record<string, object>) => ({ type: 'object', properties, required: Object.keys(properties) });
export const verdictShape = { type: 'string', enum: verdicts };
const lineShape = shapeOf({ ml: text, ro: text, en: text });
export const talkShape = shapeOf({
  // The first three come first on purpose: naming them makes the AI look at the learner's line before it judges.
  language: { type: 'string', enum: ['malayalam', 'mixed', 'english', 'none'] }, book_words: text, confused: { type: 'boolean' },
  verdict: verdictShape, better: lineShape, reply: lineShape, words: { type: 'array', items: lineShape }, new_word: lineShape,
  suggestions: { type: 'array', items: lineShape }, done: { type: 'boolean' }, blocked: { type: 'boolean' },
});

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
export const words = (value: unknown, longest: number) => (typeof value === 'string' ? value.replace(/[<>{}]/g, '').replace(/\s+/g, ' ').trim().slice(0, longest) : '');

/** The AI sometimes slips letters of another script, such as Chinese, into the middle of a word. */
export const hasForeignLetters = (line: string) => /[^\p{Script=Malayalam}\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(line);

/** The AI's own Manglish has slips, such as "ponno" for "pono", so we spell the words the way the course does.
 *  Its spelling is kept only for a word that seems to be English, such as "coffee", which we would write "kofi". */
function manglishOf(ml: string, ro: string): string {
  const [ours, theirs] = [toManglish(ml).split(' '), ro.replace(/-/g, '').split(' ')];
  if (ours.length !== theirs.length || hasForeignLetters(ro) || isMalayalamScript(ro)) return ours.join(' ');
  return ours.map((word, index) => {
    const other = theirs[index] ?? word;
    const alike = likeness(word, other);
    return alike > 0.3 && alike < 0.7 ? other : word;
  }).join(' ');
}

/** A line the AI wrote. It must be Malayalam script. */
function readLine(value: unknown): Line | null {
  if (!isRecord(value)) return null;
  const ml = words(value.ml, 200);
  if (!isMalayalamScript(ml) || hasForeignLetters(ml)) return null;
  return { ml, ro: manglishOf(ml, words(value.ro, 260)), en: words(value.en, 260) };
}
const readLines = (value: unknown) => (Array.isArray(value) ? value : []).map(readLine).filter((line): line is Line => line !== null);

export type Blocked = { isBlocked: true };
/** What the AI answered, plus whether it thinks the learner is lost. */
export type Judged = Blocked | (ReplyAnswer & { isConfused: boolean });

export function readTalk(value: unknown): Judged | null {
  if (!isRecord(value)) return null;
  if (value.blocked === true) return { isBlocked: true };
  const reply = readLine(value.reply);
  const isConfused = value.confused === true;
  const newWord = readLine(value.new_word);
  // Asking for help is never a mistake, whatever language it was in.
  const named = verdicts.find((one) => one === value.verdict);
  // The AI sometimes names the language as English and then calls the line natural anyway.
  const verdict = isConfused ? 'none' : named === 'natural' && value.language === 'english' ? 'english' : named;
  const isNatural = verdict === 'natural' || verdict === 'none';
  if (!reply || !verdict || !Array.isArray(value.suggestions)) return null;
  return {
    isBlocked: false, help: null, verdict, isConfused, better: isNatural ? null : readLine(value.better), reply,
    words: readLines(value.words).filter((line) => line.en !== '').slice(0, 20),
    newWord: newWord && newWord.ml.split(' ').length < 3 ? newWord : null,
    suggestions: readLines(value.suggestions).slice(0, 3), isGoalReached: value.done === true,
  };
}

/** Two slips the AI makes: one English word such as "thanks" is how people talk, and a line that was spoken always has a verdict. */
export function fairVerdict<Answer extends Blocked | (ReplyAnswer & { isConfused?: boolean })>(answer: Answer, learnerLine: string | null): Answer {
  if (answer.isBlocked || answer.isConfused || learnerLine === null) return answer;
  if (answer.verdict === 'none') return { ...answer, verdict: 'unclear' };
  const isOneWord = learnerLine.trim().split(/\s+/).length === 1;
  return answer.verdict === 'english' && isOneWord ? { ...answer, verdict: 'natural', better: null } : answer;
}

const nearlyTheSame = 0.85;
export const isNearlySame = (one: string, other: string) => likeness(one, other) > nearlyTheSame;
