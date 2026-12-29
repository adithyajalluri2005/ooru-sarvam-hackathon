// The calls in Talk: an auto ride, a tea stall, a market, a plan and a visit. Each has one errand and ends when it's done.
// The other person speaks lines from the course, so everything can be answered with words the lessons taught.
import { isInFirstHalf, moduleOfLine, type Course, type CourseModule, type Line, type Scene } from '../course.ts';
import type { Verdict } from '../patience.ts';
import type { ReplyAnswer, TalkRequest } from '../talkTypes.ts';
import { fairVerdict, isNearlySame, isRecord, languageShape, readTalk, readVerdict, shapeOf, talkShape, text, verdictShape, type Blocked, type Judged } from './answers.ts';
import { think, type Allowance } from './gemini.ts';
import { askAgain, recoverLesson, talkPrompt, type AgainReason, type Question } from './prompt.ts';
import { rideTwists } from './rideTwists.ts';

const driverMoves = ['other', 'price', 'objection', 'lower', 'left', 'stop', 'repeat', 'digital', 'no_change', 'paid', 'elsewhere'] as const;
/** Looking at the learner's line first makes the AI judge it better. `means` is the number of the course line that says the same. */
const lookFirst = ({ language }: Course) => ({ language: languageShape(language.name), book_words: text, means: text });
const driverShape = (course: Course) => shapeOf({ ...lookFirst(course), station: { type: 'boolean' }, move: { type: 'string', enum: driverMoves }, verdict: verdictShape, blocked: { type: 'boolean' } });
const orderItems = ['none', 'meal', 'two_teas', 'wrong'] as const;
const orderDetails = ['none', 'parcel', 'one_without', 'wrong'] as const;
const orderMoves = ['other', 'menu', 'veg', 'mild', 'person', 'price', 'decline', 'thanks', 'repeat', 'elsewhere'] as const;
const orderShape = (course: Course) => shapeOf({
  ...lookFirst(course), item: { type: 'string', enum: orderItems }, detail: { type: 'string', enum: orderDetails },
  move: { type: 'string', enum: orderMoves }, verdict: verdictShape, blocked: { type: 'boolean' },
});
const choiceShape = shapeOf({ done: { type: 'boolean' }, local: { type: 'integer' }, hint: { type: 'integer' } });

/** A line the learner could say, with the number the AI calls it by. */
type Choice = Line & { id: string };
const emptyLine: Line = { ml: '', ro: '', en: '' };
const plainLine = ({ ml, ro, en }: Line): Line => ({ ml, ro, en });
const describe = (line: Line) => [line.ml, line.ro, line.en].join(' | ');
const withNumber = (line: Choice) => `${line.id} - ${describe(line)}`;
const onceEach = (lines: Line[]) => [...new Map(lines.map((line) => [line.ml, plainLine(line)])).values()];
const spokenWords = (ml: string) => ml.normalize().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

/** A guided turn, or a sign that the learner needs help: "lost" explains the line, and "stay" says it again. */
export type Turn = Blocked | ReplyAnswer | 'lost' | 'stay';
/** In the middle of the help, only a real answer may move the talk on. */
export function needsHelp(answer: Judged | ReplyAnswer, { helpTalk }: TalkRequest): 'lost' | 'stay' | null {
  if (answer.isBlocked) return null;
  if ('isConfused' in answer && answer.isConfused) return 'lost';
  return helpTalk && (answer.verdict === 'english' || answer.verdict === 'unclear') ? 'stay' : null;
}

/** A fallback always comes with the learner's answer that follows it in the same dialogue. */
function lessonStep(dialogue: CourseModule['conversation'], request: TalkRequest) {
  // A useful unscripted turn must not reset the conversation to its greeting.
  const spoken = new Set(request.log.filter((turn) => !turn.isLearner).map((turn) => turn.text));
  const index = dialogue.findLastIndex((turn) => turn.who === 'them' && spoken.has(turn.ml));
  const at = dialogue.findIndex((turn, i) => i > index && turn.who === 'them' && dialogue[i + 1]?.who === 'you');
  const [reply, hint] = [dialogue[at], dialogue[at + 1]];
  return reply && hint ? { reply, hint } : null;
}

/** The tea stall follows its sample talk. A course without one plays the stall like any other guided call. */
function teaExample({ assignments }: Course) {
  const sample = assignments.find((one) => one.id === 'chai')?.sampleTalk;
  if (!sample?.turns || !sample.goodbye) return null;
  const turns = sample.turns.map(({ says, options }) => {
    const hint = options.find((one) => one.verdict === 'natural');
    if (!hint) throw new Error('Missing tea response');
    return { reply: says, hint };
  });
  return { turns, goodbye: sample.goodbye };
}

/** What the AI is asked: the scene, its module, and the earlier cards this learner has finished. */
export function guidedQuestion(course: Course, request: TalkRequest, scene: Scene, useDriverMoves = false) {
  const lesson = course.modulesFor(scene.id).at(-1);
  if (!lesson) throw new Error('This scene has no module');
  const tea = scene.id === 'chai' ? teaExample(course) : null;
  const isAuto = scene.id === 'auto';
  const dialogue = tea
    ? tea.turns.flatMap(({ reply, hint }) => [{ ...reply, who: 'them' as const }, { ...hint, who: 'you' as const }])
    : lesson.conversation;
  const extras = tea ? [] : lesson.lookUp;
  // The call opens after the first half of its module, so lines of the second half count like earlier cards: only once learnt.
  const halfLines = lesson.lines.filter((line) => isInFirstHalf(line.id));
  const isEarlier = (id: string) => moduleOfLine(id) < lesson.id || (moduleOfLine(id) === lesson.id && !isInFirstHalf(id));
  const earlier = [...new Set(request.knownLines)].map(course.lineById).filter((line) => isEarlier(line.id));
  const targets = tea ? [] : halfLines.filter((line) => line.kind === 'say');
  const review = earlier.filter((line) => line.kind === 'say');
  const current = onceEach([...targets, ...dialogue.filter((line) => line.who === 'you'), ...extras]);
  const answers = onceEach([...current, ...review]);
  const listening = tea ? [] : halfLines.filter((line) => line.kind === 'hear');
  const local = [...listening, ...extras, ...earlier.filter((line) => line.kind === 'hear')];
  // Count opportunities to answer, never try to recognise a learner's words in code.
  const exchanges = request.log.filter((line) => line.isLearner).length + Number(request.learnerLine !== null);
  const plannedTurns = (tea?.turns.length ?? targets.length) + Math.min(3, review.length);
  const hasMore = exchanges < plannedTurns && request.stage !== 'closing' && request.stage !== 'last';
  const vocabulary = new Set([...local, ...dialogue, ...answers].flatMap((line) => spokenWords(line.ml)));
  const twist = isAuto ? rideTwists.get(request.twist) : undefined;
  const twistHints = (twist?.hints ?? []).map(course.lineById);
  const onTheWay = twist?.when === 'ride' ? course.lineById(twist.line) : null;
  // "I'm from Mumbai" has nothing to do with the ride, unless he has just asked.
  const sideTalk = onTheWay && request.log.findLast((past) => !past.isLearner)?.text === onTheWay.ml ? onTheWay : null;
  const driverExamples: Choice[] = isAuto ? [...new Set([...targets, ...twistHints, ...earlier.filter((line) => line.id === '3.6' || line.kind === 'say')])] : [];
  const customerLines: Choice[] = tea ? [...tea.turns.map(({ hint }, index) => ({ ...plainLine(hint), id: `tea ${index + 1}` })), ...review] : [];
  const step = lessonStep(dialogue, request);
  const partners = onceEach([...local, ...dialogue.filter((line) => line.who === 'them')]);
  const question = talkPrompt(course, {
    ...scene, twist: request.twist, log: request.log, learnerLine: request.learnerLine,
    stage: request.stage, turnsLeft: request.turnsLeft, level: request.level,
    styleLines: [], stiffLines: [], knownWords: [], missedWords: request.missedWords, lastOpenings: request.lastOpenings,
    nudges: sideTalk ? ['side_talk'] : [],
  }, {
    dialogue: dialogue.map((line) => `${line.who === 'them' ? 'You' : 'Learner'}: ${describe(line)}`),
    nextPair: step ? [describe(step.reply), describe(step.hint)] : [],
    targets: targets.map(describe), review: review.map(describe), local: local.map(describe),
    learner: current.filter((line) => !targets.some((target) => target.ml === line.ml)).map(describe),
    driverExamples: driverExamples.map(withNumber), customerLines: customerLines.map(withNumber),
    turnsNeeded: hasMore ? plannedTurns - exchanges : 0,
    pending: sideTalk ? describe(sideTalk) : '', isTea: tea !== null, isAuto: useDriverMoves && isAuto,
  });
  return { question, lesson, choices: [...driverExamples, ...customerLines], answers, vocabulary, step, hasMore, partners, goal: scene.goal, tea };
}
type Facts = ReturnType<typeof guidedQuestion>;

/** The course line that says what the learner said. Only lines we gave the AI count. */
const sameInCourse = (choices: Choice[], means: unknown): Line | null => {
  const line = choices.find((one) => one.id === means);
  return line ? plainLine(line) : null;
};
/** Which line was it, and did it belong here? */
const judged = (value: Record<string, unknown>): Verdict | undefined => {
  const verdict = readVerdict(value);
  return value.move === 'elsewhere' && verdict !== 'english' ? 'off_topic' : verdict;
};

function readDriver(value: unknown, choices: Choice[]) {
  if (!isRecord(value)) return null;
  if (value.blocked === true) return { isBlocked: true } as const;
  const verdict = judged(value);
  const move = driverMoves.find((one) => one === value.move);
  if (typeof value.station !== 'boolean' || !move || !verdict) return null;
  return { isBlocked: false, station: value.station, move, verdict, better: sameInCourse(choices, value.means) } as const;
}

/** Only the driver speaks from the script. The AI decides what the passenger meant. */
async function driverTurn(course: Course, request: TalkRequest, { question, lesson, choices }: Facts, allowance: Allowance): Promise<Turn> {
  const [destination, station, fare, bargain, agreement] = lesson.conversation;
  if (!destination || !station || !fare || !bargain || !agreement) throw new Error('The auto dialogue is incomplete');
  const { lineById } = course;
  const opening = { verdict: 'none' as const, station: false, move: 'other' as const, better: null, isBlocked: false as const };
  const decision = request.learnerLine === null ? opening : await think({ name: 'talk', ...question, shape: driverShape(course), temperature: 0 }, (value) => readDriver(value, choices), allowance);
  if (decision.isBlocked) return decision;

  const { move, verdict, better } = decision;
  if (move === 'repeat') return 'lost';
  const known = new Set(request.knownLines);
  const learned = (id: string) => (known.has(id) ? [lineById(id)] : []);
  const [left, stop, getIn, tooMuch, reduce] = [lineById('4.4'), lineById('4.5'), lineById('4.7'), lineById('4.2'), lineById('4.3')];
  const [fareDue, change] = [lineById('3.6'), lineById('3.7')];
  // Recover the step from the driver's own lines. Retries replay the same step.
  const spoken = new Set(request.log.filter((line) => !line.isLearner).map((line) => line.text));
  const said = (line: Line) => spoken.has(line.ml);
  const timesSaid = (line: Line) => request.log.filter((past) => !past.isLearner && past.text === line.ml).length;
  const twist = rideTwists.get(request.twist);
  // Nothing they said moves the ride on, so the driver waits for an answer.
  const isWaiting = move === 'elsewhere' || verdict === 'unclear';
  const say = (reply: Line, hints: Line[], cue: string, isGoalReached = false): Turn => {
    const suggestions = isGoalReached ? [] : onceEach(hints).slice(0, 3);
    const answer = fairVerdict<ReplyAnswer>({
      isBlocked: false, help: null, verdict, better,
      reply: plainLine(reply), cue: move === 'elsewhere' ? `That isn't about your ride. ${cue}` : cue, words: [], newWord: null, isGoalReached, suggestions,
    }, request.learnerLine);
    return needsHelp(answer, request) ?? answer;
  };
  const finish = () => say(lineById('1.4'), [], '', true);
  const surprise = (one: NonNullable<typeof twist>) => say(lineById(one.line), [...one.hints.map(lineById), ...(one.when === 'bargain' ? learned('3.6') : [])], one.cue);
  const quote = () => say(fare, [tooMuch, ...learned('3.6'), ...learned('2.2'), reduce, bargain], 'The driver wants ₹150. Your limit is ₹120.');
  const agreed = () => say(agreement, [left, ...learned('1.4'), ...learned('1.1')], 'You are on the way. A left turn leads to the station.');
  const arrive = () => say(left, [stop], 'The driver repeats your direction. The station is just ahead.');
  const pay = () => say(fareDue, [...learned('3.3'), ...learned('1.5'), ...learned('1.4')], 'The auto has stopped. Time to pay the agreed fare.');
  const payCash = () => say(change, [...learned('3.4'), ...learned('1.1'), ...learned('1.2')], 'The driver asks about cash.');

  if (twist?.when === 'pay' && said(change)) return isWaiting ? surprise(twist) : finish();
  if (said(change)) return move === 'no_change' || move === 'paid' ? finish() : payCash();
  if (said(fareDue)) {
    if (move === 'digital' && known.has('3.7') && known.has('3.4')) return payCash();
    return move === 'paid' || move === 'digital' || move === 'no_change' ? finish() : pay();
  }
  if (said(agreement)) {
    if (move === 'stop' && twist?.when === 'pay') return surprise(twist);
    if (move === 'stop') return known.has('3.6') && (known.has('3.3') || known.has('1.5') || known.has('1.4')) ? pay() : finish();
    if (twist?.then) {
      const [happened, after] = [said(lineById(twist.line)), lineById(twist.then.line)];
      // "Okay, thanks" when they are there is as good as "stop here".
      if (said(after) && move === 'paid') return finish();
      if (said(after) || (happened && !isWaiting)) return say(after, [stop], twist.then.cue);
      if (happened || !isWaiting) return surprise(twist);
    }
    if (move === 'left' || said(left)) return arrive();
    if (move === 'paid') return say(getIn, [left], 'The ride begins. The station is to the left.');
    return agreed();
  }
  if (said(fare) || said(getIn) || decision.station) {
    if (twist?.when === 'bargain' && timesSaid(fare) === 1 && (move === 'lower' || move === 'objection')) return surprise(twist);
    if (move === 'lower') return agreed();
    if (move === 'objection') return say(fare, [reduce, ...learned('3.6'), bargain], 'The driver holds his price. Ask for a lower fare.');
    if (!said(fare) && known.has('3.1') && move !== 'price') {
      return say(getIn, [...learned('3.1'), ...learned('3.2'), ...learned('2.2')], 'Check the fare before you get in.');
    }
    return quote();
  }
  return say(destination, [station], 'You need a ride to the station.');
}

function readOrder(value: unknown, choices: Choice[]) {
  if (!isRecord(value)) return null;
  if (value.blocked === true) return { isBlocked: true } as const;
  const verdict = judged(value);
  const item = orderItems.find((one) => one === value.item);
  const detail = orderDetails.find((one) => one === value.detail);
  const move = orderMoves.find((one) => one === value.move);
  if (!verdict || !item || !detail || !move) return null;
  return { isBlocked: false, item, detail, move, verdict, better: sameInCourse(choices, value.means) } as const;
}

/** The AI interprets speech. The server chooses the stall owner's line and checks the order. */
async function teaTurn(course: Course, request: TalkRequest, { question, choices }: Facts, tea: NonNullable<Facts['tea']>, allowance: Allowance): Promise<Turn> {
  const { lineById } = course;
  const opening = { isBlocked: false, verdict: 'none', item: 'none', detail: 'none', move: 'other', better: null } as const;
  const decision = request.learnerLine === null ? opening : await think({ name: 'talk', ...question, shape: orderShape(course), temperature: 0 }, (value) => readOrder(value, choices), allowance);
  if (decision.isBlocked) return decision;
  const { item, detail, move, verdict, better } = decision;
  if (move === 'repeat') return 'lost';
  const [order, sugar, who, snacks] = tea.turns;
  if (!order || !sugar || !who || !snacks) throw new Error('Incomplete tea dialogue');
  const last = request.log.findLast((turn) => !turn.isLearner)?.text;
  const learned = (id: string) => (request.knownLines.includes(id) ? [lineById(id)] : []);
  const say = (reply: Line, hints: Line[], cue: string, isGoalReached = false): Turn => {
    const answer = fairVerdict<ReplyAnswer>({
      isBlocked: false, help: null, verdict, better, reply: plainLine(reply), cue: move === 'elsewhere' ? `That isn't about your order. ${cue}` : cue, words: [], newWord: null,
      isGoalReached, suggestions: isGoalReached ? [] : onceEach(hints).slice(0, 3),
    }, request.learnerLine);
    return needsHelp(answer, request) ?? answer;
  };
  const askForTea = () => say(order.reply, [order.hint, ...learned('2.2')], last ? 'The tea seller still needs your order for two people.' : 'You and Anu each want a tea.');
  const askSugar = () => say(sugar.reply, [sugar.hint, ...learned('2.2'), ...learned('2.3')], 'One tea should be unsweetened.');
  const askWho = () => say(who.reply, [who.hint, ...learned('2.2')], 'Anu takes hers without sugar.');
  const askSnacks = () => say(snacks.reply, [snacks.hint, ...learned('1.3'), ...learned('3.2')], last === snacks.reply.ml ? 'You just need the total for the two teas.' : 'Your order is ready. Settle the bill.');

  // Only the stall owner's pending question carries order progress, never the learner's wording.
  const hasSplit = last === who.reply.ml || last === snacks.reply.ml;
  const hasPair = last === sugar.reply.ml || hasSplit;
  if (item === 'meal' || item === 'wrong') return askForTea();
  if (item !== 'two_teas' && !hasPair) return askForTea();
  if (detail === 'wrong' || detail === 'parcel' || (!hasSplit && detail !== 'one_without')) return askSugar();
  if (move === 'price' || move === 'decline' || move === 'thanks') return say(tea.goodbye, [], '', true);
  if (last === snacks.reply.ml || move === 'person') return askSnacks();
  return askWho();
}

/** The sample ran out, so the AI picks the next pair of course lines by number. */
async function chooseExchange(course: Course, request: TalkRequest, { question, goal, partners, answers, hasMore }: Facts, allowance: Allowance) {
  const numbered = (lines: Line[]) => lines.map((line, i) => `${i + 1}. ${describe(line)}`);
  const fresh = partners.filter((line) => !request.log.some((past) => !past.isLearner && past.text === line.ml));
  const available = fresh.length ? fresh : partners;
  const retry = recoverLesson(course, question, goal, numbered(available), numbered(answers), hasMore);
  return think({ name: 'talk', ...retry, shape: choiceShape, temperature: 0 }, (value) => {
    if (!isRecord(value) || typeof value.done !== 'boolean' || typeof value.local !== 'number' || typeof value.hint !== 'number') return null;
    if (value.done && !hasMore && request.learnerLine !== null) return { kind: 'done' } as const;
    if (!hasMore && value.local === 0 && value.hint === 0) return { kind: 'end' } as const;
    const [reply, hint] = [available[value.local - 1], answers[value.hint - 1]];
    if (!reply || !hint || reply.ml === hint.ml) return null;
    return { kind: 'pair', reply, hint } as const;
  }, allowance);
}

function whatIsWrong(answer: ReplyAnswer, request: TalkRequest, vocabulary: Set<string>): AgainReason | null {
  const { ml } = answer.reply;
  const said = spokenWords(ml);
  if (!said.length || said.some((word) => !vocabulary.has(word))) return 'off_course';
  if (answer.isGoalReached || request.stage === 'last') return ml.includes('?') ? 'no_goodbye' : null;
  if (!answer.suggestions.length) return 'off_course';
  if (!request.learnerLine || answer.verdict === 'unclear') return null;
  return request.log.some((line) => !line.isLearner && isNearlySame(line.text, ml)) ? 'off_course' : null;
}

/** The other scenes: the AI writes the reply, and it may only use words from the course. */
async function lessonTurn(course: Course, request: TalkRequest, facts: Facts, allowance: Allowance): Promise<Turn> {
  const { question, lesson, answers, vocabulary, step, hasMore, partners } = facts;
  const taught = new Map(answers.map((line) => [line.ml, line]));
  const partnerLines = new Set(partners.map((line) => line.ml));
  const ask = async (which: Question): Promise<Judged> => {
    const result = await think({ name: 'talk', ...which, shape: talkShape(course), temperature: 0.2 }, (value) => readTalk(course, value), allowance);
    if (result.isBlocked) return result;
    const isGoalReached = request.learnerLine !== null && result.isGoalReached && !hasMore;
    const grounded = result.suggestions.flatMap((line) => taught.get(line.ml) ?? []);
    const hints = step && result.reply.ml === step.reply.ml ? [step.hint, ...grounded] : grounded;
    const suggestions = result.isGoalReached ? [] : onceEach(hints).slice(0, 3);
    // Check the AI's role and its hints, never compare the learner's speech to stored wording.
    const echoes = suggestions.some((line) => line.ml === result.reply.ml);
    const isWrongRole = !partnerLines.has(result.reply.ml) && (echoes || (result.reply.ml.includes('?') && taught.has(result.reply.ml)));
    return {
      ...result, better: result.better && (taught.get(result.better.ml) ?? result.better), newWord: null,
      suggestions: isWrongRole && !isGoalReached ? [] : suggestions, isGoalReached,
    };
  };
  const courseReply = (answer: ReplyAnswer, reply: Line, hints: Line[], isGoalReached = false): Turn =>
    ({ ...answer, reply: plainLine(reply), words: [], suggestions: hints.map(plainLine), isGoalReached });

  const first = fairVerdict(await ask(question), request.learnerLine);
  if (first.isBlocked) return first;
  const help = needsHelp(first, request);
  if (help) return help;
  const problem = whatIsWrong(first, request, vocabulary);
  if (!problem) return first;
  // The learner can have the last word. Avoid inventing a new line just to close the call.
  if (first.isGoalReached || request.stage === 'last') return courseReply(first, emptyLine, [], first.isGoalReached);
  let answer = first;
  if (allowance.extraCalls > 0) {
    allowance.extraCalls--;
    try {
      if (!step) {
        const choice = await chooseExchange(course, request, facts, allowance);
        return choice.kind === 'pair' ? courseReply(first, choice.reply, [choice.hint]) : courseReply(first, emptyLine, [], choice.kind === 'done');
      }
      const second = await ask(askAgain(course, question, problem, first.reply.ml));
      // The first look at the learner's line is the fair one: the second question is about the reply.
      if (!second.isBlocked) answer = { ...second, verdict: first.verdict, better: first.better };
    } catch (error) {
      console.warn(`talk: the second try failed, so a course line is used: ${error instanceof Error ? error.message : 'unknown'}`);
    }
  }
  if (!whatIsWrong(answer, request, vocabulary)) return answer;
  if (answer.isGoalReached) return courseReply(answer, emptyLine, [], true);
  if (step) return courseReply(answer, step.reply, [step.hint]);
  // If the last answer was unclear, retry the pending question, never the opening.
  const [reply, hint] = lesson.conversation.slice(-2);
  if (reply?.who === 'them' && hint?.who === 'you') return courseReply(answer, reply, [hint]);
  throw new Error('The dialogue has no matching answer');
}

export async function guidedTurn(course: Course, request: TalkRequest, scene: Scene, allowance: Allowance): Promise<Turn> {
  const facts = guidedQuestion(course, request, scene, true);
  if (facts.tea) return teaTurn(course, request, facts, facts.tea, allowance);
  return scene.id === 'auto' ? driverTurn(course, request, facts, allowance) : lessonTurn(course, request, facts, allowance);
}
