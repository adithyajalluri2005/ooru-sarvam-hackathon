// The brain: one turn of a call, a typed situation turned into a scene, and the lesson mic check.
import { lineById, modulesFor, sceneById, sceneFromOwn, type CourseLine, type Line, type OwnScene } from '../course.ts';
import { isMalayalamScript, toManglish } from '../manglish.ts';
import { verdicts } from '../patience.ts';
import { likeness } from '../similar.ts';
import type { CheckAnswer, SceneAnswer, TalkAnswer, TalkRequest } from '../talkTypes.ts';
import { newAllowance, think } from './gemini.ts';
import { askAgain, checkPrompt, scenePrompt, talkPrompt, type AgainReason, type Question } from './prompt.ts';

const text = { type: 'string' };
const shapeOf = (properties: Record<string, object>) => ({ type: 'object', properties, required: Object.keys(properties) });
const lineShape = shapeOf({ ml: text, ro: text, en: text });
export const talkShape = shapeOf({
  // These two come first on purpose: naming them makes the AI look at the learner's line before it judges.
  language: { type: 'string', enum: ['malayalam', 'mixed', 'english', 'none'] }, book_words: text,
  verdict: { type: 'string', enum: verdicts }, better: lineShape, reply: lineShape, new_word: lineShape,
  suggestions: { type: 'array', items: lineShape }, done: { type: 'boolean' }, blocked: { type: 'boolean' },
});
const sceneShape = shapeOf({
  person: text, place: text, goal: text, others: text, tone: { type: 'string', enum: ['friend', 'elder', 'shop'] },
  voice: { type: 'string', enum: ['male', 'female'] }, twists: { type: 'array', items: text }, blocked: { type: 'boolean' },
});
const checkShape = shapeOf({ works: { type: 'boolean' }, meaning: text, ro: text });

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const words = (value: unknown, longest: number) => (typeof value === 'string' ? value.replace(/[<>{}]/g, '').replace(/\s+/g, ' ').trim().slice(0, longest) : '');

/** The AI sometimes slips letters of another script, such as Chinese, into the middle of a word. */
const hasForeignLetters = (line: string) => /[^\p{Script=Malayalam}\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(line);

/** A line the AI wrote. It must be Malayalam script. If its Manglish is missing or mixed, we spell it ourselves. */
function readLine(value: unknown): Line | null {
  if (!isRecord(value)) return null;
  const ml = words(value.ml, 200);
  if (!isMalayalamScript(ml) || hasForeignLetters(ml)) return null;
  const ro = words(value.ro, 260);
  return { ml, ro: ro && !isMalayalamScript(ro) && !hasForeignLetters(ro) ? ro : toManglish(ml), en: words(value.en, 260) };
}

export function readTalk(value: unknown): TalkAnswer | null {
  if (!isRecord(value)) return null;
  if (value.blocked === true) return { isBlocked: true };
  const reply = readLine(value.reply);
  const verdict = verdicts.find((one) => one === value.verdict);
  const isNatural = verdict === 'natural' || verdict === 'none';
  if (!reply || !verdict || !Array.isArray(value.suggestions)) return null;
  const suggestions = value.suggestions.map(readLine).filter((line): line is Line => line !== null).slice(0, 3);
  return { isBlocked: false, verdict, better: isNatural ? null : readLine(value.better), reply, newWord: readLine(value.new_word), suggestions, isGoalReached: value.done === true };
}

const nearlyTheSame = 0.85;
const firstSentence = (line: string) => line.split(/[?.!,]/)[0] ?? line;

function whatIsWrong(answer: TalkAnswer, request: TalkRequest): AgainReason | null {
  if (answer.isBlocked) return null;
  const { ml } = answer.reply;
  if (request.log.some((line) => !line.isLearner && likeness(line.text, ml) > nearlyTheSame)) return 'repeat';
  if (request.stage === 'opening' && request.lastOpenings.some((line) => likeness(firstSentence(line), firstSentence(ml)) > nearlyTheSame)) return 'repeat';
  const isQuestion = ml.includes('?');
  if (request.stage === 'last') return isQuestion ? 'no_goodbye' : null;
  return isQuestion || request.stage === 'closing' ? null : 'dead_end';
}

/** A line from the course the AI hasn't said yet, for when it can't stop repeating itself. */
function courseLine(lines: CourseLine[], request: TalkRequest): Line | null {
  const isNew = (line: Line) => !request.log.some((said) => likeness(said.text, line.ml) > nearlyTheSame);
  const found = lines.find((line) => line.kind === 'hear' && line.ml.includes('?') && isNew(line)) ?? null;
  return found && { ml: found.ml, ro: found.ro, en: found.en };
}

/** One English word on its own, such as "thanks" or "okay", is how people talk. The AI sometimes forgets that. */
function fairVerdict(answer: TalkAnswer, learnerLine: string | null): TalkAnswer {
  const isOneWord = learnerLine !== null && learnerLine.trim().split(/\s+/).length === 1;
  return !answer.isBlocked && answer.verdict === 'english' && isOneWord ? { ...answer, verdict: 'natural', better: null } : answer;
}

/** Everything the AI needs to know for this turn, and the course lines the scene leans on. */
export function questionFor(request: TalkRequest): { question: Question; lines: CourseLine[] } {
  const scene = request.scene.kind === 'fixed' ? sceneById(request.scene.id) : sceneFromOwn(request.scene.scene);
  if (!scene) throw new Error('There is no such scene');
  const lines = modulesFor(scene.id).flatMap((one) => one.lines);
  const known = [...(scene.isPractice ? lines : []), ...request.knownLines.map(lineById)];
  const question = talkPrompt({
    ...scene, twist: request.twist, log: request.log, learnerLine: request.learnerLine,
    stage: request.stage, turnsLeft: request.turnsLeft, level: request.level,
    styleLines: lines.map((line) => line.ml),
    stiffLines: lines.flatMap((line) => (line.textbook && line.textbook.ml !== line.ml ? [line.textbook.ml] : [])),
    knownWords: [...new Set(known.map((line) => line.ro))].slice(-60),
    missedWords: request.missedWords, lastOpenings: request.lastOpenings,
  });
  return { question, lines };
}

export async function talk(request: TalkRequest): Promise<TalkAnswer> {
  const { question, lines } = questionFor(request);
  const allowance = newAllowance();
  const ask = (which: Question) => think({ name: 'talk', ...which, shape: talkShape, temperature: 0.6 }, readTalk, allowance);

  const first = fairVerdict(await ask(question), request.learnerLine);
  const problem = whatIsWrong(first, request);
  if (first.isBlocked || !problem) return first;
  let answer = first;
  if (allowance.extraCalls > 0) {
    allowance.extraCalls--;
    try {
      const second = await ask(askAgain(question, problem, first.reply.ml));
      // The first look at the learner's line is the fair one: the second question is about the reply.
      if (!second.isBlocked) answer = { ...second, verdict: first.verdict, better: first.better, isGoalReached: first.isGoalReached || second.isGoalReached };
    } catch (error) {
      console.warn(`talk: the second try failed, so the first reply stays: ${error instanceof Error ? error.message : 'unknown'}`);
    }
  }
  if (whatIsWrong(answer, request) !== 'repeat' || answer.isBlocked) return answer;
  const fromCourse = request.stage === 'last' ? null : courseLine(lines, request);
  return fromCourse ? { ...answer, reply: fromCourse, newWord: null } : answer;
}

export function readScene(value: unknown): SceneAnswer | null {
  if (!isRecord(value)) return null;
  if (value.blocked === true) return { isBlocked: true };
  const scene = readOwnScene(value);
  return scene && { isBlocked: false, scene };
}

/** A scene the learner's own situation became. Checked when the AI makes it, and again when the browser sends it back. */
export function readOwnScene(value: unknown): OwnScene | null {
  if (!isRecord(value)) return null;
  const [person, place, goal] = [words(value.person, 120), words(value.place, 120), words(value.goal, 200)];
  const tone = (['friend', 'shop', 'elder'] as const).find((one) => one === value.tone);
  const voice = (['male', 'female'] as const).find((one) => one === value.voice);
  if (!person || !place || !goal || !tone || !voice) return null;
  const twists = Array.isArray(value.twists) ? value.twists.map((twist) => words(twist, 160)).filter(Boolean).slice(0, 3) : [];
  return { person, place, goal, others: words(value.others, 80) || 'Nobody', tone, voice, twists };
}

export const makeScene = (situation: string): Promise<SceneAnswer> =>
  think({ name: 'scene', ...scenePrompt(situation), shape: sceneShape, temperature: 0.6 }, readScene, newAllowance());

function readCheck(value: unknown): CheckAnswer | null {
  if (!isRecord(value) || typeof value.works !== 'boolean') return null;
  return { works: value.works, meaning: words(value.meaning, 200), ro: words(value.ro, 260) };
}

export async function checkLine(lineId: string, heard: string): Promise<CheckAnswer> {
  const answer = await think({ name: 'check', ...checkPrompt(lineById(lineId), heard), shape: checkShape, temperature: 0 }, readCheck, newAllowance());
  return { ...answer, ro: answer.ro && !isMalayalamScript(answer.ro) ? answer.ro : toManglish(heard) };
}
