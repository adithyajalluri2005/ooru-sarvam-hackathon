// The brain: one turn of a call, a typed situation turned into a scene, and the lesson mic check.
import { lineById, modulesFor, modulesUpTo, sceneById, shallWeGo, stageCalls, sceneFromOwn, type CourseLine, type Line, type OwnScene } from '../course.ts';
import { isMalayalamScript, toManglish } from '../manglish.ts';
import { verdicts } from '../patience.ts';
import { likeness } from '../similar.ts';
import type { CheckAnswer, HelpAnswer, ReplyAnswer, SceneAnswer, TalkAnswer, TalkRequest } from '../talkTypes.ts';
import { talkRules } from '../settings.ts';
import { newAllowance, think, type Allowance } from './gemini.ts';
import { askAgain, checkPrompt, explainPrompt, scenePrompt, talkPrompt, type AgainReason, type Question } from './prompt.ts';

const text = { type: 'string' };
const shapeOf = (properties: Record<string, object>) => ({ type: 'object', properties, required: Object.keys(properties) });
const lineShape = shapeOf({ ml: text, ro: text, en: text });
export const talkShape = shapeOf({
  // These two come first on purpose: naming them makes the AI look at the learner's line before it judges.
  language: { type: 'string', enum: ['malayalam', 'mixed', 'english', 'none'] }, book_words: text, confused: { type: 'boolean' }, 
  verdict: { type: 'string', enum: verdicts }, better: lineShape, reply: lineShape, words: { type: 'array', items: lineShape }, new_word: lineShape,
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

/** What the AI answered, plus whether it thinks the learner is lost. */
type Judged = { isBlocked: true } | (ReplyAnswer & { isConfused: boolean });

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
  const suggestions = value.suggestions.map(readLine).filter((line): line is Line => line !== null).slice(0, 3);
  const replyWords = (Array.isArray(value.words) ? value.words : []).map(readLine).filter((line): line is Line => line !== null && line.en !== '').slice(0, 20);
  return { isBlocked: false, help: null, verdict, isConfused, better: isNatural ? null : readLine(value.better), reply, words: replyWords, newWord: newWord && newWord.ml.split(' ').length < 3 ? newWord : null, suggestions, isGoalReached: value.done === true };
}

const nearlyTheSame = 0.85;
const firstSentence = (line: string) => line.split(/[?.!,]/)[0] ?? line;

/** Clear ways to ask for help. The AI notices the others itself. A long line may only be telling a story about it. */
const helpWords = /ഒന്നൂടെ പറ|പതുക്കെ പറ|എന്താ പറഞ്ഞ|എന്ന് പറഞ്ഞാൽ എന്താ|എന്ന് വെച്ചാൽ എന്താ|അണ്ടർസ്റ്റാൻഡ്|വാട്ട് ഡസ്|(don.?t|didn.?t) (understand|get|catch)|\bmean(ing)?\b/iu;
const isAskingForHelp = (line: string) => helpWords.test(line) || (/മനസ്സ?ിലായില്ല/.test(line) && line.trim().split(/\s+/).length <= 6);

// The first two only make the AI think before it chooses.
const helpShape = shapeOf({ they_said: text, to_whom: { type: 'string', enum: ['you', 'the line'] }, wants: { type: 'string', enum: ['explain', 'go_on', 'replied'] }, say: text });
type Help = { wants: 'explain'; say: string } | { wants: 'go_on' | 'replied' };
function readHelp(value: unknown): Help | null {
  if (!isRecord(value)) return null;
  if (value.wants === 'go_on' || value.wants === 'replied') return { wants: value.wants };
  // We add "shall we go?" ourselves, so one from the AI would be said twice.
  const say = words(value.say, 600).replace(/(\s*(നമുക്ക് )?(പോവാം|പോകാം)[?.!]*)+$/u, '');
  return value.wants === 'explain' && /[a-z]{2}/i.test(say) && !hasForeignLetters(say) ? { wants: 'explain', say } : null;
}

const everydayAnswers = ['ആ', 'ഇല്ല', 'വേണം', 'വേണ്ട', 'അതെ', 'ശരി'];
/** The AI once "explained" a word nobody had said. Any part of an explanation with such a word is left out. */
function onlyRealWords(say: string, said: string[]): string {
  const real = [...said, ...everydayAnswers].flatMap(scriptWords);
  const isReal = (word: string) => real.some((one) => one === word || (word.length > 2 && one.slice(0, 3) === word.slice(0, 3)));
  return say.split(/(?<=[.,?!])\s+/).filter((part) => scriptWords(part).every(isReal)).join(' ').replace(/,$/, '.');
}

const goOn: HelpAnswer = { isBlocked: false, help: 'go_on' };
/** Explains the last line of the talk. Null when the learner isn't asking anything and simply replied to that line. */
async function explain(request: TalkRequest, allowance: Allowance): Promise<HelpAnswer | null> {
  const { log, learnerLine, lastMeaning, helpTalk } = request;
  const index = log.findLastIndex((line) => !line.isLearner);
  const line = log[index];
  if (!line || learnerLine === null) return null;
  const before = log.slice(Math.max(0, index - 3), index).map((one) => `${one.isLearner ? 'Learner' : 'You'}: ${one.text}`);
  const question = explainPrompt({ line: line.text, meaning: lastMeaning, before, couldSay: request.couldSay, help: helpTalk ?? [], learnerLine });
  const answer = await think({ name: 'explain', ...question, shape: helpShape, temperature: 0.3 }, readHelp, allowance);
  if (answer.wants !== 'explain') return answer.wants === 'go_on' ? goOn : null;
  const real = onlyRealWords(answer.say, [...log.map((one) => one.text), learnerLine, ...(helpTalk ?? []).filter((one) => one.isLearner).map((one) => one.text), ...request.couldSay.map((one) => one.ml)]);
  const said = `${/[a-z]{2}/i.test(real) || !lastMeaning ? real || answer.say : `It means: ${lastMeaning}`} ${shallWeGo.ml}`;
  return { isBlocked: false, help: 'explain', said: { ml: said, ro: toManglish(said), en: '' } };
}

function whatIsWrong(answer: Judged, request: TalkRequest): AgainReason | null {
  if (answer.isBlocked) return null;
  const { ml } = answer.reply;
  if (request.log.some((line) => !line.isLearner && likeness(line.text, ml) > nearlyTheSame)) return 'repeat';
  if (request.stage === 'opening' && request.lastOpenings.some((line) => likeness(firstSentence(line), firstSentence(ml)) > nearlyTheSame)) return 'repeat';
  const isQuestion = ml.includes('?');
  if (request.stage === 'last') return isQuestion ? 'no_goodbye' : null;
  if (!isQuestion && request.stage !== 'closing') return 'dead_end';
  return newWordsIn(answer, request).length > talkRules.mostNewWords ? 'new_words' : null;
}

const scriptWords = (line: string) => line.split(/[^\u0d00-\u0d7f\u200b-\u200d]+/).filter(Boolean);
/** Malayalam words change their endings, so words that start the same way count as the same word. */
const isSameWord = (one: string, other: string) => one === other || (Math.min(one.length, other.length) >= 4 && one.slice(0, 4) === other.slice(0, 4));
/** English words written in Malayalam letters, such as "സ്റ്റേഷൻ" for station, need no lesson. */
const isEnglishWord = (word: string, meanings: Line[]) => meanings.some((one) => one.ml.includes(word) && likeness(toManglish(word), one.en) > 0.6);

/** The words of a reply that no lesson up to this stage has taught. Only calls at the end of a stage are counted. */
export function newWordsIn(answer: { isBlocked: true } | ReplyAnswer, { scene, log, learnerLine }: TalkRequest): string[] {
  if (answer.isBlocked || scene.kind !== 'fixed' || !stageCalls.has(Number(scene.id))) return [];
  const taught = modulesUpTo(Number(scene.id)).flatMap((one) => [...one.lines, ...one.lookUp, ...one.conversation]).map((line) => line.ml);
  const learnerSaid = [learnerLine ?? '', ...log.filter((line) => line.isLearner).map((line) => line.text)];
  const known = [...new Set([...taught, ...learnerSaid].flatMap(scriptWords))];
  return scriptWords(answer.reply.ml).filter((word) => !known.some((one) => isSameWord(one, word)) && !isEnglishWord(word, answer.words));
}

/** A line from the course the AI hasn't said yet, for when it can't stop repeating itself. */
function courseLine(lines: CourseLine[], request: TalkRequest): Line | null {
  const isNew = (line: Line) => !request.log.some((said) => likeness(said.text, line.ml) > nearlyTheSame);
  const found = lines.find((line) => line.kind === 'hear' && line.ml.includes('?') && isNew(line)) ?? null;
  return found && { ml: found.ml, ro: found.ro, en: found.en };
}

/** Two slips the AI makes: one English word such as "thanks" is how people talk, and a line that was spoken always has a verdict. */
function fairVerdict(answer: Judged, learnerLine: string | null): Judged {
  if (answer.isBlocked || answer.isConfused || learnerLine === null) return answer;
  if (answer.verdict === 'none') return { ...answer, verdict: 'unclear' };
  const isOneWord = learnerLine.trim().split(/\s+/).length === 1;
  return answer.verdict === 'english' && isOneWord ? { ...answer, verdict: 'natural', better: null } : answer;
}

/** Everything the AI needs to know for this turn, and the course lines the scene leans on. */
export function questionFor(request: TalkRequest): { question: Question; lines: CourseLine[] } {
  const scene = request.scene.kind === 'fixed' ? sceneById(request.scene.id) : sceneFromOwn(request.scene.scene);
  if (!scene) throw new Error('There is no such scene');
  const lines = modulesFor(scene.id).flatMap((one) => one.lines);
  const known = [...request.knownLines.map(lineById), ...(scene.isPractice ? lines : [])];
  const styleStep = Math.max(1, Math.floor(lines.length / 10));
  const question = talkPrompt({
    ...scene, twist: request.twist, log: request.log, learnerLine: request.learnerLine,
    stage: request.stage, turnsLeft: request.turnsLeft, level: request.level,
    styleLines: lines.filter((_, index) => index % styleStep === 0).map((line) => line.ml),
    stiffLines: lines.flatMap((line) => (line.textbook && line.textbook.ml !== line.ml ? [line.textbook.ml] : [])),
    knownWords: [...new Set(known.map((line) => line.ml).reverse())].slice(0, talkRules.mostKnownLines),
    missedWords: request.missedWords, lastOpenings: request.lastOpenings,
  });
  return { question, lines };
}

export async function talk(request: TalkRequest): Promise<TalkAnswer> {
  const allowance = newAllowance();
  if (request.learnerLine !== null && (request.helpTalk || isAskingForHelp(request.learnerLine))) {
    const help = await explain(request, allowance);
    if (help) return help;
    // They replied to the line itself, so the talk goes on. That is one more question for the AI.
    if (allowance.extraCalls < 1) return goOn;
    allowance.extraCalls--;
  }
  const { question, lines } = questionFor(request);
  const ask = (which: Question) => think({ name: 'talk', ...which, shape: talkShape, temperature: 0.6 }, readTalk, allowance);

  const first = fairVerdict(await ask(question), request.learnerLine);
  if (!first.isBlocked && first.isConfused) {
    if (allowance.extraCalls < 1) return goOn;
    allowance.extraCalls--;
    return (await explain(request, allowance)) ?? goOn;
  }
  // In the middle of the help, only a real answer may move the talk on. Anything else brings the same line back.
  if (request.helpTalk && !first.isBlocked && (first.verdict === 'english' || first.verdict === 'unclear')) return goOn;
  const problem = whatIsWrong(first, request);
  if (first.isBlocked || !problem) return first;
  let answer = first;
  if (allowance.extraCalls > 0) {
    allowance.extraCalls--;
    try {
      const second = await ask(askAgain(question, problem, first.reply.ml, newWordsIn(first, request)));
      // The first look at the learner's line is the fair one: the second question is about the reply.
      const isEasier = problem !== 'new_words' || newWordsIn(second, request).length < newWordsIn(first, request).length;
      if (!second.isBlocked && isEasier) answer = { ...second, verdict: first.verdict, better: first.better, isGoalReached: first.isGoalReached || second.isGoalReached };
    } catch (error) {
      console.warn(`talk: the second try failed, so the first reply stays: ${error instanceof Error ? error.message : 'unknown'}`);
    }
  }
  if (answer.isBlocked) return answer;
  if (whatIsWrong(answer, request) !== 'repeat') return answer;
  const fromCourse = request.stage === 'last' ? null : courseLine(lines, request);
  return fromCourse ? { ...answer, reply: fromCourse, words: [], newWord: null } : answer;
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
