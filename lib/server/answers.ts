// Reads what the AI sent back. Nothing from an AI is used before it has been through here.
import type { Course, Line } from '../course.ts';
import { verdicts } from '../patience.ts';
import { likeness } from '../similar.ts';
import type { ReplyAnswer } from '../talkTypes.ts';

export const text = { type: 'string' };
export const shapeOf = (properties: Record<string, object>) => ({ type: 'object', properties, required: Object.keys(properties) });
export const verdictShape = { type: 'string', enum: verdicts };
const lineShape = shapeOf({ ml: text, ro: text, en: text });
export const languageShape = (name: string) => ({ type: 'string', enum: [name.toLowerCase(), 'mixed', 'english', 'none'] });
export const talkShape = ({ language }: Course) => shapeOf({
  // The first few come first on purpose: naming them makes the AI look at the learner's line before it judges.
  language: languageShape(language.name), book_words: text, they_meant: text, better: lineShape, confused: { type: 'boolean' },
  verdict: verdictShape, reply: lineShape, words: { type: 'array', items: lineShape }, new_word: lineShape,
  suggestions: { type: 'array', items: lineShape }, done: { type: 'boolean' }, blocked: { type: 'boolean' },
});

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
export const words = (value: unknown, longest: number) => (typeof value === 'string' ? value.replace(/[<>{}]/g, '').replace(/\s+/g, ' ').trim().slice(0, longest) : '');

/** The AI's own English letters have slips, such as "ponno" for "pono", so we spell the words the way the course does.
 *  Its spelling is kept only for a word that seems to be English, such as "coffee", which we would write "kofi". */
function latinOf(course: Course, ml: string, ro: string): string {
  const [ours, theirs] = [course.toLatin(ml).split(' '), ro.replace(/-/g, '').split(' ')];
  if (ours.length !== theirs.length || course.hasForeignLetters(ro) || course.hasScript(ro)) return ours.join(' ');
  return ours.map((word, index) => {
    const other = theirs[index] ?? word;
    const alike = likeness(word, other);
    return alike > 0.3 && alike < 0.7 ? other : word;
  }).join(' ');
}

/** A line the AI wrote. It must be in the language's own script. */
function readLine(course: Course, value: unknown): Line | null {
  if (!isRecord(value)) return null;
  const ml = words(value.ml, 200);
  if (!course.hasScript(ml) || course.hasForeignLetters(ml)) return null;
  return { ml, ro: latinOf(course, ml, words(value.ro, 260)), en: words(value.en, 260) };
}
const readLines = (course: Course, value: unknown) => (Array.isArray(value) ? value : []).map((one) => readLine(course, one)).filter((line): line is Line => line !== null);

export type Blocked = { isBlocked: true };
/** What the AI answered, plus whether it thinks the learner is lost. `better` is still there for every line: settled() decides whether it's shown. */
export type Judged = Blocked | (ReplyAnswer & { isConfused: boolean });

/** "I came from Mumbai" once became "You came from Mumbai", and "it wasn't" became "wasn't it?". Such a correction is no use. */
const saysYou = (english: string) => /\byou(r|rs)?\b/i.test(english);
const isAsking = (english: string) => english.trim().endsWith('?');
const aboutTheSame = (better: Line | null, meant: string) =>
  (better && meant && ((saysYou(better.en) && !saysYou(meant)) || (isAsking(better.en) && !isAsking(meant))) ? null : better);

/** The AI sometimes names the language as English and then calls the line natural anyway. */
export function readVerdict({ verdict, language }: Record<string, unknown>): (typeof verdicts)[number] | undefined {
  const named = verdicts.find((one) => one === verdict);
  return named === 'natural' && language === 'english' ? 'english' : named;
}

export function readTalk(course: Course, value: unknown): Judged | null {
  if (!isRecord(value)) return null;
  if (value.blocked === true) return { isBlocked: true };
  const reply = readLine(course, value.reply);
  const isConfused = value.confused === true;
  const newWord = readLine(course, value.new_word);
  // Asking for help is never a mistake, whatever language it was in.
  const verdict = isConfused ? 'none' : readVerdict(value);
  if (!reply || !verdict || !Array.isArray(value.suggestions)) return null;
  return {
    isBlocked: false, help: null, verdict, isConfused, better: aboutTheSame(readLine(course, value.better), words(value.they_meant, 260)), reply,
    words: readLines(course, value.words).filter((line) => line.en !== '').slice(0, 20),
    newWord: newWord && newWord.ml.split(' ').length < 3 ? newWord : null,
    suggestions: readLines(course, value.suggestions).slice(0, 3), isGoalReached: value.done === true,
  };
}

/** Two slips the AI makes: one English word such as "thanks" is how people talk, and a line that was spoken always has a verdict. */
export function fairVerdict<Answer extends Blocked | (ReplyAnswer & { isConfused?: boolean })>(answer: Answer, learnerLine: string | null): Answer {
  if (answer.isBlocked || answer.isConfused || learnerLine === null) return answer;
  if (answer.verdict === 'none') return { ...answer, verdict: 'unclear' };
  const isOneWord = learnerLine.trim().split(/\s+/).length === 1;
  return answer.verdict === 'english' && isOneWord ? { ...answer, verdict: 'natural' } : answer;
}

const nearlyTheSame = 0.85;
export const isNearlySame = (one: string, other: string) => likeness(one, other) > nearlyTheSame;
