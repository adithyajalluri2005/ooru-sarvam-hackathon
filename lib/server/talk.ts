// The brain: one turn of a call, a typed situation turned into a scene, and the lesson mic check.
import { isGuidedCall, sceneFromOwn, type Course, type CourseLine, type Line, type OwnScene, type Scene } from '../course.ts';
import { ownCall, talkRules } from '../settings.ts';
import { likeness } from '../similar.ts';
import type { CheckAnswer, HelpAnswer, ReplyAnswer, SceneAnswer, TalkAnswer, TalkRequest } from '../talkTypes.ts';
import { fairVerdict, isNearlySame, isRecord, readTalk, shapeOf, talkShape, text, words, type Judged } from './answers.ts';
import { settled, soundsLikeABook } from './bookish.ts';
import { newAllowance, think, type Allowance } from './gemini.ts';
import { guidedQuestion, guidedTurn, needsHelp, type Turn } from './guidedCalls.ts';
import { askAgain, checkPrompt, explainPrompt, scenePrompt, talkPrompt, type AgainReason, type Question } from './prompt.ts';

const sceneShape = shapeOf({
  person: text, place: text, goal: text, others: text, tone: { type: 'string', enum: ['friend', 'elder', 'shop'] },
  voice: { type: 'string', enum: ['male', 'female'] }, twists: { type: 'array', items: text }, blocked: { type: 'boolean' },
});
const checkShape = shapeOf({ works: { type: 'boolean' }, meaning: text, ro: text });

// When the learner is lost

/** The lines in module 2 that ask for help: "I didn't get that", "say it again", "slowly", "what does that mean?". */
const helpLines = ['2.1', '2.2', '2.3', '2.9'];
const englishHelp = /(don.?t|didn.?t) (understand|get|catch)|\bmean(ing)?\b|\b(say|come) (that |it )?again\b/i;
/** Clear ways to ask for help. The AI notices the others itself. A long line may only be telling a story about it. */
function isAskingForHelp({ lineById, scriptWords, toLatin }: Course, line: string) {
  if (englishHelp.test(line)) return true;
  const said = scriptWords(line);
  if (!said.length || said.length > 6) return false;
  // Speech recognition may write "I don't understand" in the letters of the language.
  if (said.some((word) => likeness(toLatin(word), 'understand') > 0.55)) return true;
  return helpLines.some((id) => {
    const words = scriptWords(lineById(id).ml);
    // All the words of a help line are in it, or it's nearly the same line.
    return isNearlySame(line, lineById(id).ml) || words.every((word) => said.some((one) => one === word || (word.length > 4 && likeness(one, word) > 0.8)));
  });
}

// The first two only make the AI think before it chooses.
const helpShape = shapeOf({ they_said: text, to_whom: { type: 'string', enum: ['you', 'the line'] }, wants: { type: 'string', enum: ['explain', 'go_on', 'replied'] }, say: text });
type Help = { wants: 'explain'; say: string } | { wants: 'go_on' | 'replied' };
function readHelp({ language, hasForeignLetters, scriptWords }: Course, value: unknown): Help | null {
  if (!isRecord(value)) return null;
  if (value.wants === 'go_on' || value.wants === 'replied') return { wants: value.wants };
  // We add "shall we go?" ourselves, so one from the AI would be said twice.
  const goWords = new Set([...language.goingOnWords, ...scriptWords(language.shallWeGo.ml)]);
  const isShallWeGo = (part: string) => !/[a-z]/i.test(part) && scriptWords(part).length > 0 && scriptWords(part).every((word) => goWords.has(word));
  const parts = words(value.say, 600).split(/(?<=[.?!])\s+/);
  while (parts.length > 1 && isShallWeGo(parts.at(-1) ?? '')) parts.pop();
  const say = parts.join(' ');
  return value.wants === 'explain' && /[a-z]{2}/i.test(say) && !hasForeignLetters(say) ? { wants: 'explain', say } : null;
}

/** The AI once "explained" a word nobody had said. Any part of an explanation with such a word is left out. */
function onlyRealWords({ scriptWords, moduleById }: Course, say: string, said: string[]): string {
  // The first module holds everyday answers, such as yes, no and okay.
  const everyday = moduleById(1)?.lines.flatMap((line) => [line.ml, line.textbook?.ml ?? '']) ?? [];
  const real = [...said, ...everyday].flatMap(scriptWords);
  const isReal = (word: string) => real.some((one) => one === word || (word.length > 2 && one.slice(0, 3) === word.slice(0, 3)));
  return say.split(/(?<=[.,?!])\s+/).filter((part) => scriptWords(part).every(isReal)).join(' ').replace(/,$/, '.');
}

const goOn: HelpAnswer = { isBlocked: false, help: 'go_on' };
/** Explains the last line of the talk. Null when the learner isn't asking anything and simply replied to that line. */
async function explain(course: Course, request: TalkRequest, allowance: Allowance): Promise<HelpAnswer | null> {
  const { log, learnerLine, lastMeaning, helpTalk } = request;
  const index = log.findLastIndex((line) => !line.isLearner);
  const line = log[index];
  if (!line || learnerLine === null) return null;
  const before = log.slice(Math.max(0, index - 3), index).map((one) => `${one.isLearner ? 'Learner' : 'You'}: ${one.text}`);
  const question = explainPrompt(course, { line: line.text, meaning: lastMeaning, before, couldSay: request.couldSay, help: helpTalk ?? [], learnerLine });
  const answer = await think({ name: 'explain', ...question, shape: helpShape, temperature: 0.3 }, (value) => readHelp(course, value), allowance);
  if (answer.wants !== 'explain') return answer.wants === 'go_on' ? goOn : null;
  const real = onlyRealWords(course, answer.say, [...log.map((one) => one.text), learnerLine, ...(helpTalk ?? []).filter((one) => one.isLearner).map((one) => one.text), ...request.couldSay.map((one) => one.ml)]);
  const said = `${/[a-z]{2}/i.test(real) || !lastMeaning ? real || answer.say : `It means: ${lastMeaning}`} ${course.language.shallWeGo.ml}`;
  return { isBlocked: false, help: 'explain', said: { ml: said, ro: course.toLatin(said), en: '' } };
}

// Open calls: the end of a stage, skipping ahead, and the learner's own situation

function whatIsWrong(course: Course, answer: Judged, request: TalkRequest): AgainReason | null {
  if (answer.isBlocked) return null;
  const { ml } = answer.reply;
  if (request.log.some((line) => !line.isLearner && isNearlySame(line.text, ml))) return 'repeat';
  const firstSentence = (line: string) => line.split(/[?.!,]/)[0] ?? line;
  if (request.stage === 'opening' && request.lastOpenings.some((line) => isNearlySame(firstSentence(line), firstSentence(ml)))) return 'repeat';
  const isQuestion = ml.includes('?');
  if (request.stage === 'last') return isQuestion ? 'no_goodbye' : null;
  if (!isQuestion && request.stage !== 'closing') return 'dead_end';
  return newWordsIn(course, answer, request).length > talkRules.mostNewWords ? 'new_words' : null;
}

/** Words change their endings, so words that start the same way count as the same word. */
const isSameWord = (one: string, other: string) => one === other || (Math.min(one.length, other.length) >= 4 && one.slice(0, 4) === other.slice(0, 4));
/** English words written in the language's letters, such as "station", need no lesson. */
const isEnglishWord = ({ toLatin }: Course, word: string, meanings: Line[]) => meanings.some((one) => one.ml.includes(word) && likeness(toLatin(word), one.en) > 0.6);

/** The words of a reply that no lesson up to this stage has taught. Only calls at the end of a stage are counted. */
export function newWordsIn(course: Course, answer: { isBlocked: true } | ReplyAnswer, { scene, log, learnerLine }: TalkRequest): string[] {
  const { scriptWords } = course;
  if (answer.isBlocked || scene.kind !== 'fixed' || !course.stageCalls.has(Number(scene.id))) return [];
  const taught = course.modulesUpTo(Number(scene.id)).flatMap((one) => [...one.lines, ...one.lookUp, ...one.conversation, ...one.conversation2]).map((line) => line.ml);
  const learnerSaid = [learnerLine ?? '', ...log.filter((line) => line.isLearner).map((line) => line.text)];
  const known = [...new Set([...taught, ...learnerSaid].flatMap(scriptWords))];
  return scriptWords(answer.reply.ml).filter((word) => !known.some((one) => isSameWord(one, word)) && !isEnglishWord(course, word, answer.words));
}

/** A line from the course the AI hasn't said yet, for when it can't stop repeating itself. */
function courseLine(lines: CourseLine[], request: TalkRequest): Line | null {
  const isNew = (line: Line) => !request.log.some((said) => isNearlySame(said.text, line.ml));
  const found = lines.find((line) => line.kind === 'hear' && line.ml.includes('?') && isNew(line)) ?? null;
  return found && { ml: found.ml, ro: found.ro, en: found.en };
}

/** Their own situation is worth practising only if the other person doesn't hand them the goal. */
function nudgesFor({ scene, stage, log }: TalkRequest): string[] {
  if (scene.kind !== 'own' || stage !== 'middle') return [];
  const turn = log.filter((line) => line.isLearner).length + 1;
  return [...(turn <= ownCall.turnsHoldingBack ? ['hold_back'] : []), ...(turn === ownCall.twistOnTurn ? ['bring_twist'] : [])];
}

function openQuestion(course: Course, request: TalkRequest, scene: Scene) {
  const lines = course.modulesFor(scene.id).flatMap((one) => one.lines);
  // What the learner has done comes first, newest first. The rest of the stage fills what's left.
  const known = [...request.knownLines.map(course.lineById).reverse(), ...(scene.isPractice ? [...lines].reverse() : [])];
  const styleStep = Math.max(1, Math.floor(lines.length / 10));
  const question = talkPrompt(course, {
    ...scene, twist: request.twist, log: request.log, learnerLine: request.learnerLine,
    stage: request.stage, turnsLeft: request.turnsLeft, level: request.level,
    styleLines: lines.filter((_, index) => index % styleStep === 0).map((line) => line.ml),
    stiffLines: lines.flatMap((line) => (line.textbook && line.textbook.ml !== line.ml ? [line.textbook.ml] : [])),
    knownWords: [...new Set(known.map((line) => line.ml))].slice(0, talkRules.mostKnownLines),
    missedWords: request.missedWords, lastOpenings: request.lastOpenings, nudges: nudgesFor(request),
  });
  return { question, lines };
}

async function openTurn(course: Course, request: TalkRequest, scene: Scene, allowance: Allowance): Promise<Turn> {
  const { question, lines } = openQuestion(course, request, scene);
  const ask = (which: Question) => think({ name: 'talk', ...which, shape: talkShape(course), temperature: 0.6 }, (value) => readTalk(course, value), allowance);

  const first = fairVerdict(await ask(question), request.learnerLine);
  if (first.isBlocked) return first;
  const help = needsHelp(first, request);
  if (help) return help;
  const problem = whatIsWrong(course, first, request);
  if (!problem) return first;
  let answer = first;
  if (allowance.extraCalls > 0) {
    allowance.extraCalls--;
    try {
      const second = await ask(askAgain(course, question, problem, first.reply.ml, newWordsIn(course, first, request)));
      // The first look at the learner's line is the fair one: the second question is about the reply.
      const isEasier = problem !== 'new_words' || newWordsIn(course, second, request).length < newWordsIn(course, first, request).length;
      if (!second.isBlocked && isEasier) answer = { ...second, verdict: first.verdict, better: first.better, isGoalReached: first.isGoalReached || second.isGoalReached };
    } catch (error) {
      console.warn(`talk: the second try failed, so the first reply stays: ${error instanceof Error ? error.message : 'unknown'}`);
    }
  }
  if (whatIsWrong(course, answer, request) !== 'repeat') return answer;
  const fromCourse = request.stage === 'last' ? null : courseLine(lines, request);
  return fromCourse ? { ...answer, reply: fromCourse, words: [], newWord: null } : answer;
}

function sceneOf(course: Course, { scene: choice }: TalkRequest): Scene {
  const scene = choice.kind === 'fixed' ? course.sceneById(choice.id) : sceneFromOwn(choice.scene);
  if (!scene) throw new Error('There is no such scene');
  return scene;
}
/** The bare question, without the checks and second tries. Only /compare uses it. */
export function questionFor(course: Course, request: TalkRequest): Question {
  const scene = sceneOf(course, request);
  return (isGuidedCall(scene) ? guidedQuestion : openQuestion)(course, request, scene).question;
}

export async function talk(course: Course, request: TalkRequest): Promise<TalkAnswer> {
  const [answer, bookish] = await Promise.all([answerTo(course, request), soundsLikeABook(course, request.learnerLine)]);
  return answer.isBlocked || answer.help ? answer : settled(answer, request, bookish);
}

async function answerTo(course: Course, request: TalkRequest): Promise<TalkAnswer> {
  const scene = sceneOf(course, request);
  const allowance = newAllowance();
  if (request.learnerLine !== null && (request.helpTalk || isAskingForHelp(course, request.learnerLine))) {
    const help = await explain(course, request, allowance);
    if (help) return help;
    // They replied to the line itself, so the talk goes on. That is one more question for the AI.
    if (allowance.extraCalls < 1) return goOn;
    allowance.extraCalls--;
  }
  const turn = await (isGuidedCall(scene) ? guidedTurn : openTurn)(course, request, scene, allowance);
  if (turn !== 'lost') return turn === 'stay' ? goOn : turn;
  if (allowance.extraCalls < 1) return goOn;
  allowance.extraCalls--;
  return (await explain(course, request, allowance)) ?? goOn;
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

export const makeScene = (course: Course, situation: string): Promise<SceneAnswer> =>
  think({ name: 'scene', ...scenePrompt(course, situation), shape: sceneShape, temperature: 0.6 }, readScene, newAllowance());

function readCheck(value: unknown): CheckAnswer | null {
  if (!isRecord(value) || typeof value.works !== 'boolean') return null;
  return { works: value.works, meaning: words(value.meaning, 200), ro: words(value.ro, 260) };
}

export async function checkLine(course: Course, lineId: string, heard: string): Promise<CheckAnswer> {
  const answer = await think({ name: 'check', ...checkPrompt(course, course.lineById(lineId), heard), shape: checkShape, temperature: 0 }, readCheck, newAllowance());
  return { ...answer, ro: answer.ro && !course.hasScript(answer.ro) ? answer.ro : course.toLatin(heard) };
}
