// The brain: one turn of a call, a typed situation turned into a scene, and the lesson mic check.
import { assignments, lineById, moduleOfLine, modulesFor, sceneById, sceneFromOwn, type CourseLine, type CourseModule, type Line, type OwnScene } from '../course.ts';
import { isMalayalamScript, toManglish } from '../manglish.ts';
import { verdicts } from '../patience.ts';
import { likeness } from '../similar.ts';
import type { CheckAnswer, SceneAnswer, TalkAnswer, TalkRequest } from '../talkTypes.ts';
import { newAllowance, think } from './gemini.ts';
import { askAgain, checkPrompt, recoverLesson, scenePrompt, talkPrompt, type AgainReason, type Question } from './prompt.ts';

const text = { type: 'string' };
const shapeOf = (properties: Record<string, object>) => ({ type: 'object', properties, required: Object.keys(properties) });
const lineShape = shapeOf({ ml: text, ro: text, en: text });
const judgement = {
  // These two come first on purpose: naming them makes the AI look at the learner's line before it judges.
  language: { type: 'string', enum: ['malayalam', 'mixed', 'english', 'none'] }, book_words: text,
  verdict: { type: 'string', enum: verdicts }, better: lineShape,
};
export const talkShape = shapeOf({
  ...judgement, reply: lineShape, new_word: lineShape,
  suggestions: { type: 'array', items: lineShape }, done: { type: 'boolean' }, blocked: { type: 'boolean' },
});
const autoModule = assignments.find((one) => one.id === 'auto')?.opensAfterModule;
const driverMoves = ['other', 'price', 'objection', 'lower', 'left', 'stop', 'repeat', 'digital', 'no_change', 'paid'] as const;
const driverShape = shapeOf({
  station: { type: 'boolean' }, move: { type: 'string', enum: driverMoves },
  verdict: judgement.verdict, blocked: { type: 'boolean' },
});
const orderItems = ['none', 'meal', 'two_teas', 'wrong'] as const;
const orderDetails = ['none', 'parcel', 'one_without', 'wrong'] as const;
const orderMoves = ['other', 'menu', 'veg', 'mild', 'person', 'price', 'decline', 'thanks', 'repeat'] as const;
const orderShape = shapeOf({
  item: { type: 'string', enum: orderItems }, detail: { type: 'string', enum: orderDetails },
  move: { type: 'string', enum: orderMoves }, verdict: judgement.verdict, blocked: { type: 'boolean' },
});
const choiceShape = shapeOf({ done: { type: 'boolean' }, local: { type: 'integer' }, hint: { type: 'integer' } });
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

const spokenWords = (ml: string) => ml.normalize().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

function whatIsWrong(answer: TalkAnswer, request: TalkRequest, vocabulary?: Set<string>): AgainReason | null {
  if (answer.isBlocked) return null;
  const { ml } = answer.reply;
  if (vocabulary) {
    const words = spokenWords(ml);
    if (!words.length || words.some((word) => !vocabulary.has(word))) return 'off_course';
    if (answer.isGoalReached || request.stage === 'last') return ml.includes('?') ? 'no_goodbye' : null;
    if (!answer.suggestions.length) return 'off_course';
    if (!request.learnerLine || answer.verdict === 'unclear') return null;
    const repeated = request.log.some((line) => !line.isLearner && likeness(line.text, ml) > nearlyTheSame);
    return repeated ? 'off_course' : null;
  }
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

const describe = (line: Line) => [line.ml, line.ro, line.en].join(' | ');

function courseAnswers(lines: Line[]) {
  return [...new Map(lines.map(({ ml, ro, en }) => [ml, { ml, ro, en }])).values()];
}

// A fallback always comes with the learner answer that follows it in the same dialogue.
function lessonStep(dialogue: CourseModule['conversation'], request: TalkRequest) {
  // A useful unscripted turn must not reset the conversation to its greeting.
  const spoken = new Set(request.log.filter((turn) => !turn.isLearner).map((turn) => turn.text));
  const index = dialogue.findLastIndex((turn) => turn.who === 'them' && spoken.has(turn.ml));
  const at = dialogue.findIndex((turn, i) => i > index && turn.who === 'them' && dialogue[i + 1]?.who === 'you');
  const reply = dialogue[at];
  const hint = dialogue[at + 1];
  if (reply && hint) return { reply, hint };
  return null;
}

function teaExample() {
  const sample = assignments.find((one) => one.id === 'chai')?.sampleTalk;
  if (!sample?.turns || !sample.goodbye) throw new Error('Missing tea assignment');
  const turns = sample.turns.map(({ says, options }) => {
    const answer = options.find((one) => one.verdict === 'natural');
    if (!answer) throw new Error('Missing tea response');
    return { reply: says, hint: answer };
  });
  return { turns, goodbye: sample.goodbye };
}

/** Practice rehearses one dialogue. Assignments can also draw on earlier cards the learner finished. */
export function questionFor(request: TalkRequest, useDriverMoves = false) {
  const scene = request.scene.kind === 'fixed' ? sceneById(request.scene.id) : sceneFromOwn(request.scene.scene);
  if (!scene) throw new Error('There is no such scene');
  const related = modulesFor(scene.id);
  const lesson = request.scene.kind === 'fixed' ? related.at(-1) : undefined;
  const tea = scene.id === 'chai' ? teaExample() : undefined;
  const counter = tea ? 'TEA' : scene.isPractice && lesson?.id === 5 ? 'LUNCH' : undefined;
  const dialogue = tea ? tea.turns.flatMap(({ reply, hint }) => [
    { ...reply, who: 'them' as const }, { ...hint, who: 'you' as const },
  ]) : lesson?.conversation ?? [];
  const lines = lesson?.lines ?? related.flatMap((one) => one.lines);
  const extras = tea ? [] : lesson?.lookUp ?? [];
  const earlier = scene.isPractice ? [] : [...new Set(request.knownLines)].map(lineById)
    .filter((line) => !lesson || moduleOfLine(line.id) < lesson.id);
  const targets = tea ? [] : lines.filter((line) => line.kind === 'say');
  const review = earlier.filter((line) => line.kind === 'say');
  const current = lesson ? courseAnswers([
    ...targets, ...dialogue.filter((line) => line.who === 'you'),
    ...extras,
  ]) : [];
  const answers = courseAnswers([...current, ...review]);
  const listening = tea ? [] : lines.filter((line) => line.kind === 'hear');
  const local = lesson ? [...listening, ...extras, ...earlier.filter((line) => line.kind === 'hear')] : [];
  // Count opportunities to answer, never try to recognise a learner's words in code.
  const exchanges = request.log.filter((line) => line.isLearner).length + Number(request.learnerLine !== null);
  // Each ordinary module has five speaking cards. Review stays optional and bounded.
  const practiceTurns = (tea?.turns.length ?? targets.length) + Math.min(3, review.length);
  const hasMore = Boolean(lesson && exchanges < practiceTurns && request.stage !== 'closing' && request.stage !== 'last');
  const vocabulary = lesson && new Set([...local, ...dialogue, ...answers].flatMap((line) => spokenWords(line.ml)));
  const driverExamples = lesson && lesson.id === autoModule ? [
    ...targets, ...earlier.filter((line) => line.id === '3.6' || line.kind === 'say'),
  ] : [];
  const step = lesson && lessonStep(dialogue, request);
  const partners = lesson ? courseAnswers([...local, ...dialogue.filter((line) => line.who === 'them')]) : [];
  const question = talkPrompt({
    ...scene, twist: request.twist, log: request.log, learnerLine: request.learnerLine,
    stage: request.stage, turnsLeft: request.turnsLeft, level: request.level,
    styleLines: lines.map((line) => line.ml),
    stiffLines: lines.flatMap((line) => (line.textbook && line.textbook.ml !== line.ml ? [line.textbook.ml] : [])),
    knownWords: [...new Set(earlier.map((line) => line.ro))].slice(-60),
    missedWords: request.missedWords, lastOpenings: request.lastOpenings,
  }, lesson && {
    counter, dialogue: dialogue.map((line) => `${line.who === 'them' ? 'You' : 'Learner'}: ${describe(line)}`),
    nextPair: step ? [describe(step.reply), describe(step.hint)] : [],
    targets: targets.map(describe),
    review: review.map(describe),
    local: local.map(describe),
    learner: current.filter((line) => !targets.some((target) => target.ml === line.ml)).map(describe),
    driverExamples: driverExamples.map((line) => `${line.id} - ${describe(line)}`),
    turnsNeeded: hasMore ? practiceTurns - exchanges : 0,
    isAuto: useDriverMoves && lesson.id === autoModule,
  });
  return { question, lines, lesson, answers, vocabulary, step, hasMore, partners, goal: scene.goal, tea, counter };
}

function readDriver(value: unknown) {
  if (!isRecord(value)) return null;
  if (value.blocked === true) return { isBlocked: true } as const;
  const verdict = verdicts.find((one) => one === value.verdict);
  const move = driverMoves.find((one) => one === value.move);
  if (typeof value.station !== 'boolean' || !move || !verdict) return null;
  return { isBlocked: false, station: value.station, move, verdict } as const;
}

/** Only the driver speaks from the script. The AI decides what the passenger meant. */
async function driverTurn(request: TalkRequest, question: Question, lesson: CourseModule): Promise<TalkAnswer> {
  const [destination, station, fare, bargain, agreement] = lesson.conversation;
  if (!destination || !station || !fare || !bargain || !agreement) throw new Error('The auto dialogue is incomplete');
  const opening = { verdict: 'none' as const, station: false, move: 'other' as const, isBlocked: false as const };
  const decision = request.learnerLine === null ? opening : await think({
    name: 'talk', ...question, shape: driverShape, temperature: 0,
  }, readDriver, newAllowance());
  if (decision.isBlocked) return decision;

  const { move, verdict } = decision;
  const known = new Set(request.scene.kind === 'fixed' && request.scene.id === 'auto' ? request.knownLines : []);
  const learned = (id: string) => known.has(id) ? [lineById(id)] : [];
  const left = lineById('4.4');
  const stop = lineById('4.5');
  const getIn = lineById('4.7');
  const tooMuch = lineById('4.2');
  const reduce = lineById('4.3');
  // Recover the step from the driver's own lines. Retries replay the same step.
  const spoken = new Set(request.log.filter((line) => !line.isLearner).map((line) => line.text));
  const said = (line: Line) => spoken.has(line.ml);
  const fareDue = lineById('3.6');
  const change = lineById('3.7');
  const choices = (reply: Line, hints: Line[], cue: string, reached = false): TalkAnswer => {
    const suggestions = reached ? [] : courseAnswers(hints).slice(0, 3);
    const needsHelp = verdict !== 'natural' && verdict !== 'none';
    return fairVerdict({
      isBlocked: false, verdict, better: needsHelp ? suggestions[0] ?? null : null,
      reply: { ml: reply.ml, ro: reply.ro, en: reply.en }, cue, newWord: null, isGoalReached: reached, suggestions,
    }, request.learnerLine);
  };
  const finish = () => choices(learned('1.4')[0] ?? { ml: '', ro: '', en: '' }, [], '', true);
  const quote = () => choices(
    fare,
    [tooMuch, ...learned('3.6'), ...learned('2.2'), reduce, bargain],
    'The driver wants ₹150. Your limit is ₹120.');
  const agreed = () => choices(agreement, [left, ...learned('1.4'), ...learned('1.1')], 'You are on the way. A left turn leads to the station.');
  const arrive = () => choices(left, [stop], 'The driver repeats your direction. The station is just ahead.');
  const pay = () => choices(fareDue, [...learned('3.3'), ...learned('1.5'), ...learned('1.4')], 'The auto has stopped. Time to pay the agreed fare.');
  const payCash = () => choices(change, [...learned('3.4'), ...learned('1.1'), ...learned('1.2')], 'The driver asks about cash.');

  if (said(change)) {
    if (move === 'no_change' || move === 'paid') return finish();
    return payCash();
  }
  if (said(fareDue)) {
    if (move === 'digital' && known.has('3.7') && known.has('3.4')) return payCash();
    if (move === 'paid' || move === 'digital' || move === 'no_change') return finish();
    return pay();
  }
  if (said(agreement)) {
    if (move === 'stop') {
      if (known.has('3.6') && (known.has('3.3') || known.has('1.5') || known.has('1.4'))) return pay();
      return finish();
    }
    if (move === 'left' || said(left)) return arrive();
    if (move === 'paid') return choices(getIn, [left], 'The ride begins. The station is to the left.');
    return agreed();
  }
  if (said(fare) || said(getIn) || decision.station) {
    if (move === 'lower') return agreed();
    if (move === 'objection') {
      return choices(fare, [reduce, ...learned('3.6'), bargain], 'The driver holds his price. Ask for a lower fare.');
    }
    if (said(fare) && move === 'repeat') {
      return choices(fare, [tooMuch, ...learned('2.3'), ...learned('3.6'), reduce], 'You hear the fare again. Your limit is ₹120.');
    }
    if (said(fare)) return quote();
    if (known.has('3.1') && move !== 'price') {
      return choices(getIn, [...learned('3.1'), ...learned('3.2'), ...learned('2.2')], 'Check the fare before you get in.');
    }
    return quote();
  }
  return choices(destination, [station], 'You need a ride to the station.');
}

function readOrder(value: unknown) {
  if (!isRecord(value)) return null;
  if (value.blocked === true) return { isBlocked: true } as const;
  const verdict = verdicts.find((one) => one === value.verdict);
  const item = orderItems.find((one) => one === value.item);
  const detail = orderDetails.find((one) => one === value.detail);
  const move = orderMoves.find((one) => one === value.move);
  if (!verdict || !item || !detail || !move) return null;
  return { isBlocked: false, item, detail, move, verdict } as const;
}

const emptyLine = { ml: '', ro: '', en: '' };

/** The model interprets speech. The server chooses a course line and checks the order. */
async function counterTurn(request: TalkRequest, facts: ReturnType<typeof questionFor>): Promise<TalkAnswer> {
  const { question, lesson, tea } = facts;
  if (!lesson) throw new Error('The counter needs a lesson');
  const opening = { isBlocked: false, verdict: 'none', item: 'none', detail: 'none', move: 'other' } as const;
  const decision = request.learnerLine === null ? opening : await think({
    name: 'talk', ...question, shape: orderShape, temperature: 0,
  }, readOrder, newAllowance());
  if (decision.isBlocked) return decision;
  const { item, detail, move, verdict } = decision;
  const last = request.log.findLast((turn) => !turn.isLearner)?.text;
  const respond = (reply: Line, hints: Line[], cue: string, reached = false): TalkAnswer => {
    const suggestions = reached ? [] : courseAnswers(hints).slice(0, 3);
    return fairVerdict({
      isBlocked: false, verdict, better: null, reply: { ml: reply.ml, ro: reply.ro, en: reply.en },
      newWord: null, isGoalReached: reached, suggestions, cue,
    }, request.learnerLine);
  };

  if (tea) {
    const [order, sugar, who, snacks] = tea.turns;
    if (!order || !sugar || !who || !snacks) throw new Error('Incomplete tea dialogue');
    const learned = (id: string) => request.knownLines.includes(id) ? [lineById(id)] : [];
    const askForTea = () => respond(order.reply, [order.hint, ...learned('2.2')],
      last && move !== 'repeat' ? 'The tea seller still needs your order for two people.' : 'You and Anu each want a tea.');
    const askSugar = () => respond(sugar.reply, [sugar.hint, ...learned('2.2'), ...learned('2.3')], 'One tea should be unsweetened.');
    const askWho = () => respond(who.reply, [who.hint, ...learned('2.2')], 'Anu takes hers without sugar.');
    const askSnacks = () => respond(snacks.reply, [snacks.hint, ...learned('1.3'), ...learned('3.2')],
      last === snacks.reply.ml ? 'You just need the total for the two teas.' : 'Your order is ready. Settle the bill.');
    const finish = () => respond(tea.goodbye, [], '', true);

    // Only the stall owner's pending question carries order progress, never the learner's wording.
    const hasSplit = last === who.reply.ml || last === snacks.reply.ml;
    const hasPair = last === sugar.reply.ml || hasSplit;
    if (item === 'meal' || item === 'wrong') return askForTea();
    if (item !== 'two_teas' && !hasPair) return askForTea();
    if (detail === 'wrong' || detail === 'parcel' || (!hasSplit && detail !== 'one_without')) return askSugar();
    if (move === 'price' || move === 'decline' || move === 'thanks') return finish();
    if (last === snacks.reply.ml || move === 'person') return askSnacks();
    return askWho();
  }

  const [openingLine, , menu, readBack] = lesson.conversation;
  if (!openingLine || !menu || !readBack) throw new Error('Incomplete lunch dialogue');
  const meal = lineById('5.1');
  const parcel = lineById('5.5');
  const extra = lineById('5.8');
  const soldOut = lineById('5.7');
  const pending = last === extra.ml || last === readBack.ml;
  if (item === 'wrong' || item === 'two_teas') {
    return respond(openingLine, [meal, lineById('5.2')], 'You need lunch to take home.');
  }
  if (item === 'meal' || pending) {
    if (detail === 'parcel') return respond(emptyLine, [], '', true);
    // Once the meal is confirmed, the only open point is whether to pack it.
    const answered = last === extra.ml && move !== 'repeat';
    if (answered || last === readBack.ml || move === 'mild' || move === 'price' || move === 'decline') {
      return respond(readBack, [parcel], 'The waiter confirms the meal. You want it packed to take home.');
    }
    return respond(extra, [lineById('5.4'), parcel], 'You prefer a mild curry and want lunch packed.');
  }
  if (move === 'veg') return respond(soldOut, [meal], 'The veg biryani has sold out. Vegetarian meals are available.');
  if (move === 'menu' || detail === 'parcel' || last === menu.ml || last === soldOut.ml) {
    return respond(menu, [lineById('5.3'), meal], 'You want a vegetarian lunch.');
  }
  return respond(openingLine, [lineById('5.2'), meal], 'There is no menu on the wall.');
}

async function chooseExchange(
  request: TalkRequest, question: Question, goal: string, partners: Line[], answers: Line[],
  hasMore: boolean, allowance: ReturnType<typeof newAllowance>,
) {
  const numbered = (lines: Line[]) => lines.map((line, i) => `${i + 1}. ${describe(line)}`);
  const fresh = partners.filter((line) => !request.log.some((past) => !past.isLearner && past.text === line.ml));
  const available = fresh.length ? fresh : partners;
  const retry = recoverLesson(question, goal, numbered(available), numbered(answers), hasMore);
  return think({ name: 'talk', ...retry, shape: choiceShape, temperature: 0 }, (value) => {
    if (!isRecord(value) || typeof value.done !== 'boolean' || typeof value.local !== 'number' || typeof value.hint !== 'number') return null;
    if (value.done && !hasMore && request.learnerLine !== null) return { kind: 'done' } as const;
    if (!hasMore && value.local === 0 && value.hint === 0) return { kind: 'end' } as const;
    const reply = available[value.local - 1];
    const hint = answers[value.hint - 1];
    if (!reply || !hint || reply.ml === hint.ml) return null;
    return { kind: 'pair', reply, hint } as const;
  }, allowance);
}

export async function talk(request: TalkRequest): Promise<TalkAnswer> {
  const facts = questionFor(request, true);
  if (facts.counter) return counterTurn(request, facts);
  const { question, lines, lesson, answers, vocabulary, step, hasMore, partners, goal } = facts;
  if (lesson && lesson.id === autoModule) return driverTurn(request, question, lesson);
  const allowance = newAllowance();
  const taught = new Map(answers.map((line) => [line.ml, line]));
  const partnerLines = new Set(partners.map((line) => line.ml));
  const ask = async (which: Question) => {
    const result = await think({ name: 'talk', ...which, shape: talkShape, temperature: lesson ? 0.2 : 0.6 }, readTalk, allowance);
    if (!lesson || result.isBlocked) return result;
    const isGoalReached = request.learnerLine !== null && result.isGoalReached && !hasMore;
    const paired = step && result.reply.ml === step.reply.ml;
    const grounded = result.suggestions.flatMap((line) => taught.get(line.ml) ?? []);
    const hints = paired ? [step.hint, ...grounded] : grounded;
    const suggestions = result.isGoalReached ? [] : courseAnswers(hints).slice(0, 3);
    const better = result.better && taught.get(result.better.ml);
    // Check the AI's role and its hints, never compare the learner's speech to stored wording.
    const partner = partnerLines.has(result.reply.ml);
    const echoes = suggestions.some((line) => line.ml === result.reply.ml);
    const wrongRole = !partner && (echoes || (result.reply.ml.includes('?') && taught.has(result.reply.ml)));
    return { ...result, better: better ?? null, newWord: null, suggestions: wrongRole && !isGoalReached ? [] : suggestions, isGoalReached };
  };

  const first = fairVerdict(await ask(question), request.learnerLine);
  const problem = whatIsWrong(first, request, vocabulary);
  if (first.isBlocked || !problem) return first;
  if (lesson && (first.isGoalReached || request.stage === 'last')) {
    // A learner can have the last word. Avoid inventing a new line just to close the call.
    return { ...first, reply: { ml: '', ro: '', en: '' }, suggestions: [] };
  }
  let answer = first;
  if (allowance.extraCalls > 0) {
    allowance.extraCalls--;
    try {
      if (lesson && !step) {
        // The sample ran out. Spend the existing retry on choosing a pair, not another free-form line.
        const choice = await chooseExchange(request, question, goal, partners, answers, hasMore, allowance);
        if (choice.kind === 'pair') return { ...first, reply: choice.reply, suggestions: [choice.hint], isGoalReached: false };
        return { ...first, reply: { ml: '', ro: '', en: '' }, suggestions: [], isGoalReached: choice.kind === 'done' };
      } else {
        const second = await ask(askAgain(question, problem, first.reply.ml));
        // The first look at the learner's line is the fair one: the second question is about the reply.
        if (!second.isBlocked) answer = { ...second, verdict: first.verdict, better: first.better, isGoalReached: lesson ? second.isGoalReached : first.isGoalReached || second.isGoalReached };
      }
    } catch (error) {
      console.warn(`talk: the second try failed, so the first reply stays: ${error instanceof Error ? error.message : 'unknown'}`);
    }
  }
  if (answer.isBlocked) return answer;
  if (lesson) {
    if (!whatIsWrong(answer, request, vocabulary)) return answer;
    if (answer.isGoalReached) {
      return { ...answer, reply: { ml: '', ro: '', en: '' }, suggestions: [] };
    }
    if (step) return { ...answer, reply: step.reply, suggestions: courseAnswers([step.hint]) };
    // If the last answer was unclear, retry the pending question, never the opening.
    const [reply, hint] = lesson.conversation.slice(-2);
    if (reply?.who === 'them' && hint?.who === 'you') return { ...answer, reply, suggestions: courseAnswers([hint]) };
    throw new Error('The dialogue has no matching answer');
  }
  if (whatIsWrong(answer, request) !== 'repeat') return answer;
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
