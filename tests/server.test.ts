import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { POST as hearRoute } from '../app/api/hear/route.ts';
import { POST as reportRoute } from '../app/api/report/route.ts';
import { POST as speakRoute } from '../app/api/speak/route.ts';
import { POST as talkRoute } from '../app/api/talk/route.ts';
import { isGuidedCall } from '../lib/course.ts';
import { readTalk } from '../lib/server/answers.ts';
import { firstLanguage, languages, type LanguageCode } from '../lib/languages.ts';
import { courseIn } from '../lib/server/courses.ts';
import { guidedQuestion } from '../lib/server/guidedCalls.ts';
import { makeScene } from '../lib/server/talk.ts';
import { speakers, timeouts } from '../lib/settings.ts';
import { isTalkAnswer, type TalkRequest } from '../lib/talkTypes.ts';

const course = courseIn('ml');
const { assignments, lineById, moduleById, modules, sceneById, stageCalls } = course;
const line = (ml: string, ro = 'x', en = 'x') => ({ ml, ro, en });
const goodReply = { language: 'malayalam', book_words: '', they_meant: '', confused: false, verdict: 'natural', better: line('', ''), reply: line('ചായ വേണോ?', 'chaaya veno?', 'Want tea?'), words: [line('ചായ', 'chaaya', 'tea'), line('', '')], new_word: line('', ''), suggestions: [line('ആ', 'aa', 'Yes')], done: false, blocked: false };
const request = {
  language: 'ml', turnId: 'one', scene: { kind: 'fixed', id: '1' }, twist: '', log: [], learnerLine: 'വേണ്ട', stage: 'middle', turnsLeft: 8,
  level: 'normal', knownLines: ['1.1'], missedWords: [], lastOpenings: [],
};
type Answer = object | number | 'slow' | 'asleep' | 'nonsense';
const calls = { sarvam: 0, gemini: 0, prism: 0 };
/** How sure the pretend Prism is that a line sounds like a book. */
let bookish: number | 'down' = 0.5;
const madeUp = 'pretend-only';
const realFetch = globalThis.fetch;
const realWarn = console.warn;
const realError = console.error;
let printed: string[] = [];

/** A pretend internet. Each AI question gets the next answer; the last one repeats. */
function answerWith(...answers: Answer[]) {
  let index = 0;
  globalThis.fetch = async (address, options) => {
    if (String(address).endsWith('systemone')) {
      calls.prism++;
      return bookish === 'down' ? new Response('down', { status: 503 }) : Response.json({ answers: { sounds: { probabilities: { everyday: 1 - bookish, written: bookish } } } });
    }
    const isGemini = String(address).includes('google');
    calls[isGemini ? 'gemini' : 'sarvam']++;
    if (String(address).endsWith('speech-to-text')) return Response.json({ transcript: 'വേണ്ട' });
    if (String(address).endsWith('text-to-speech')) return Response.json({ audios: [Buffer.from('sound').toString('base64')] });
    const answer = answers[Math.min(index++, answers.length - 1)];
    if (typeof answer === 'number') return new Response('down', { status: answer });
    if (answer === 'slow') throw new DOMException('Too slow', 'TimeoutError');
    if (answer === 'asleep') return new Promise<Response>(() => {});
    assert.ok(options?.signal, 'every outside call has a time limit');
    const text = answer === 'nonsense' ? 'I think...' : JSON.stringify(answer);
    return Response.json(isGemini ? { candidates: [{ content: { parts: [{ text }] } }] } : { choices: [{ message: { content: text } }] });
  };
}
let sends = 0;
/** A new visitor every 50 requests, so the tests don't run into the limit for one visitor. */
const send = (route: (request: Request) => Promise<Response>, body: BodyInit, headers: Record<string, string> = {}, language = 'ml') =>
  route(new Request(`http://localhost/api/x?language=${language}`, { method: 'POST', body, headers: { host: 'localhost', 'x-forwarded-for': `tests ${Math.floor(sends++ / 50)}`, ...headers } }));
let turn = 0;
const sendTalk = (part: object = {}) => send(talkRoute, JSON.stringify({ ...request, turnId: `turn ${++turn}`, ...part }));

beforeEach(() => {
  Object.assign(calls, { sarvam: 0, gemini: 0, prism: 0 });
  bookish = 0.5;
  process.env.SARVAM_API_KEY = madeUp;
  process.env.GEMINI_API_KEY = madeUp;
  printed = [];
  console.warn = console.error = (...words: unknown[]) => { printed.push(words.join(' ')); };
});
afterEach(() => {
  globalThis.fetch = realFetch;
  console.warn = realWarn;
  console.error = realError;
});

const fixed = (id: string) => ({ kind: 'fixed' as const, id });
const questionFor = (part: Omit<Partial<TalkRequest>, 'scene'> & { scene: { kind: 'fixed'; id: string } }) => {
  const scene = sceneById(part.scene.id);
  assert.ok(scene);
  return guidedQuestion(course, { ...request, stage: 'middle', level: 'normal', lastMeaning: '', couldSay: [], helpTalk: null, ...part }, scene);
};
const guidedIds = assignments.map((one) => one.id);

test('a call in Talk adds earlier learned lines, never later ones or unknown ids', () => {
  const twist = 'Where are you from?';
  const { system } = questionFor({ twist, missedWords: ['unknown_progress_entry'], knownLines: ['1.1', '3.6', '5.1'], scene: fixed('auto') }).question;
  assert.ok(system.includes(lineById('4.1').ml));
  assert.ok(system.includes(moduleById(4)!.conversation[4]!.ml));
  assert.ok(!system.includes(twist) && !system.includes('unknown_progress_entry'));
  assert.ok(!system.includes(lineById('5.1').ro));
  assert.ok(!system.includes(lineById('3.2').ro));
  assert.doesNotMatch(system, /\{\w+\}/);
  assert.ok(!system.includes('Carry on chatting'));
  for (const id of ['1.1', '3.6']) assert.ok(system.includes(lineById(id).ml + ' | ' + lineById(id).ro + ' | ' + lineById(id).en));
});

test('every call in Talk supplies a complete prompt, all its cards and at least one learner line', () => {
  for (const id of guidedIds) {
    const { question, answers, step, lesson, tea } = questionFor({ scene: fixed(id), stage: 'opening', learnerLine: null });
    assert.doesNotMatch(question.system, /\{\w+\}/);
    assert.ok(step, id);
    assert.ok(answers.some((line) => line.ml === step.hint.ml), id);
    assert.ok(question.system.includes(step.reply.ml), id);
    if (!tea) for (const card of lesson.lines.slice(0, 8)) assert.ok(question.system.includes(card.ml), card.id);
  }
});

test('only the calls in Talk are guided', () => {
  const ids = [...modules.map((one) => String(one.id)), ...guidedIds].filter((id) => { const scene = sceneById(id); return scene && isGuidedCall(scene); });
  assert.deepEqual(ids, guidedIds);
});

const driver = (move: string, station = false) => ({ verdict: 'natural', station, move, blocked: false });
const orderMeaning = (item: string, detail = 'none', move = 'other') => ({
  item, detail, move, verdict: 'natural', blocked: false,
});

function teaSample() {
  const sample = assignments.find((one) => one.id === 'chai')?.sampleTalk;
  assert.ok(sample?.turns && sample.goodbye);
  return { turns: sample.turns, goodbye: sample.goodbye };
}

function counterCall(id: 'chai', knownLines: string[] = []) {
  const log: { isLearner: boolean; text: string }[] = [];
  return async (line: { ml: string } | null) => {
    const response = await sendTalk({
      scene: fixed(id), stage: line ? 'middle' : 'opening', learnerLine: line?.ml ?? null, log, knownLines,
    });
    assert.equal(response.status, 200);
    const turn = await response.json();
    if (line) log.push({ isLearner: true, text: line.ml });
    if (turn.reply?.ml) log.push({ isLearner: false, text: turn.reply.ml });
    return turn;
  };
}

test('the tea prompt contains only its own sample talk', () => {
  const tea = questionFor({ knownLines: ['1.3', '3.2'], stage: 'opening', learnerLine: null, scene: fixed('chai') });
  const sample = teaSample();
  for (const turn of sample.turns.slice(1)) assert.ok(tea.question.system.includes(turn.says.ml));
  assert.ok(!tea.question.system.includes(moduleById(5)!.conversation[2]!.ml));
  assert.ok(!tea.answers.some((hint) => hint.ml === lineById('5.1').ml));
});

test('the tea assignment follows the tea example and checks both the quantity and sugar split', async () => {
  const say = counterCall('chai', ['1.3', '2.2', '3.2', '3.3', '3.4', '3.7']);
  const sample = teaSample();
  const log = [];
  let turn = await say(null);
  answerWith(orderMeaning('two_teas'), orderMeaning('none', 'one_without'),
    orderMeaning('none', 'none', 'person'), orderMeaning('none', 'none', 'price'));
  for (const step of sample.turns) {
    assert.equal(turn.reply.ml, step.says.ml);
    const hint = step.options.find((option) => option.verdict === 'natural')!;
    assert.equal(turn.suggestions[0].ml, hint.ml);
    assert.equal(turn.isGoalReached, false);
    log.push(turn.reply.ml);
    turn = await say(hint);
  }
  assert.equal(new Set(log).size, 4);
  assert.equal(turn.isGoalReached, true);
  assert.equal(turn.reply.ml, sample.goodbye.ml);
  assert.deepEqual(turn.suggestions, []);
  assert.equal(calls.sarvam, 4);
});

test('lunch, payment, wrong sugar and a corrected quantity cannot win the tea goal', async () => {
  const say = counterCall('chai', ['3.1', '3.3']);
  const sample = teaSample();
  const prompt = (index: number) => sample.turns[index]!.says.ml;
  answerWith(orderMeaning('meal'), orderMeaning('none', 'none', 'price'), orderMeaning('two_teas'),
    orderMeaning('none', 'wrong'), orderMeaning('none', 'one_without'),
    orderMeaning('wrong'), orderMeaning('none', 'none', 'price'));
  assert.equal((await say(null)).reply.ml, prompt(0));
  for (const [id, next] of [['5.1', 0], ['3.1', 0], ['1.1', 1], ['1.2', 1], ['1.3', 2], ['1.1', 0], ['3.1', 0]] as const) {
    const turn = await say(lineById(id));
    assert.equal(turn.isGoalReached, false);
    assert.equal(turn.reply.ml, prompt(next));
    assert.ok(turn.suggestions.every((hint: { ml: string }) => hint.ml !== lineById('5.1').ml));
  }
});

test('the amount due is not a sugar answer, and a later sugar correction clears the old choice', async () => {
  const say = counterCall('chai', ['2.2', '3.1']);
  const sample = teaSample();
  const [order, sugar, who] = sample.turns;
  assert.ok(order && sugar && who);
  const teas = order.options.find((option) => option.verdict === 'natural')!;
  const split = sugar.options.find((option) => option.verdict === 'natural')!;
  answerWith(orderMeaning('two_teas'), orderMeaning('none', 'none', 'price'),
    orderMeaning('none', 'one_without'), orderMeaning('none', 'wrong'),
    orderMeaning('none', 'none', 'price'), orderMeaning('none', 'one_without', 'price'));
  await say(null);
  await say(teas);
  const earlyBill = await say(lineById('3.1'));
  assert.equal(earlyBill.reply.ml, sugar.says.ml);
  assert.equal(earlyBill.isGoalReached, false);
  assert.equal((await say(split)).reply.ml, who.says.ml);
  assert.equal((await say(lineById('1.2'))).reply.ml, sugar.says.ml);
  assert.equal((await say(lineById('3.1'))).isGoalReached, false);
  assert.equal((await say({ ml: split.ml + ' ' + lineById('3.1').ml })).isGoalReached, true);
});

test('a blocked or malformed response cannot approve a tea order', async () => {
  const say = counterCall('chai');
  await say(null);
  answerWith({ blocked: true });
  assert.deepEqual(await say(lineById('1.1')), { isBlocked: true });
  answerWith({ ...goodReply, done: true });
  const response = await sendTalk({ scene: fixed('chai'), learnerLine: lineById('5.1').ml });
  assert.equal(response.status, 502);
  assert.deepEqual(calls, { sarvam: 3, gemini: 1, prism: 2 });
});

test('a direct combined tea order can skip questions the learner already answered', async () => {
  const say = counterCall('chai');
  const sample = teaSample();
  const spoken = sample.turns.slice(0, 2).map((turn) => turn.options.find((one) => one.verdict === 'natural')!.ml);
  answerWith(orderMeaning('two_teas', 'one_without', 'price'));
  const turn = await say({ ml: spoken.join(' ') });
  assert.equal(turn.isGoalReached, true);
  assert.equal(turn.reply.ml, sample.goodbye.ml);
  assert.equal(calls.sarvam, 1);
});

test('the fare is one step. The ride continues through the turn and the stop', async () => {
  const lesson = moduleById(4)!;
  for (const id of ['auto']) {
    const scene = fixed(id);
    const knownLines = ['3.6'];
    const log: { isLearner: boolean; text: string }[] = [];
    const say = async (card: string | null) => {
      const learnerLine = card ? lineById(card).ml : null;
      const response = await sendTalk({ scene, stage: card ? 'middle' : 'opening', learnerLine, knownLines, log });
      assert.equal(response.status, 200);
      const turn = await response.json();
      if (learnerLine) log.push({ isLearner: true, text: learnerLine });
      if (turn.reply.ml) log.push({ isLearner: false, text: turn.reply.ml });
      return turn;
    };
    const opening = await say(null);
    assert.equal(opening.reply.ml, lesson.conversation[0]?.ml);
    assert.deepEqual(opening.suggestions.map((one: { ml: string }) => one.ml), [lineById('4.1').ml]);
    answerWith(driver('other'), driver('lower'), driver('other', true), driver('objection'), driver('lower'),
      driver('other'), driver('left'), driver('stop'));
    assert.deepEqual((await say('1.5')).reply, opening.reply);
    assert.deepEqual((await say('4.3')).reply, opening.reply);
    const fare = await say('4.1');
    assert.equal(fare.reply.ml, lesson.conversation[2]?.ml);
    assert.equal(fare.suggestions.some((hint: { ml: string }) => hint.ml === lineById('3.6').ml), id === 'auto');
    const pushBack = await say('4.2');
    assert.equal(pushBack.isGoalReached, false);
    assert.equal(pushBack.suggestions[0].ml, lineById('4.3').ml);
    const deal = await say('4.3');
    assert.equal(deal.reply.ml, lesson.conversation[4]?.ml);
    assert.equal(deal.isGoalReached, false);
    assert.equal(deal.suggestions[0].ml, lineById('4.4').ml);
    assert.equal((await say('1.5')).isGoalReached, false);
    const left = await say('4.4');
    assert.equal(left.suggestions[0].ml, lineById('4.5').ml);
    assert.equal(left.isGoalReached, false);
    const arrival = await say('4.5');
    assert.equal(arrival.isGoalReached, true);
    assert.deepEqual(arrival.suggestions, []);
  }
});

test('in the auto ride a correction says the same thing, in the words of the course', async () => {
  const log = [{ isLearner: false, text: moduleById(4)!.conversation[0]!.ml }];
  const say = async (said: object, learnerLine: string) => {
    answerWith({ ...driver('other', true), ...said });
    return (await sendTalk({ scene: fixed('auto'), learnerLine, log })).json();
  };
  const book = await say({ verdict: 'textbook', means: '4.1' }, lineById('4.1').textbook!.ml);
  assert.deepEqual([book.verdict, book.better.ml], ['textbook', lineById('4.1').ml]);
  assert.notEqual(book.better.ml, book.suggestions[0].ml, 'the next line to say is not a correction');
  assert.equal((await say({ verdict: 'textbook', means: '99.9' }, 'ഞാൻ')).better, null, 'only lines we gave the AI');
  assert.equal((await say({ language: 'english', means: '4.1' }, 'ഐ വാണ്ട് ടു ഗോ')).verdict, 'english');
});

test('a good line about something else is not praised, and the driver asks again', async () => {
  const opening = moduleById(4)!.conversation[0]!;
  answerWith(driver('elsewhere'));
  const answer = await (await sendTalk({ scene: fixed('auto'), learnerLine: 'ടോയ്‌ലറ്റ് എവിടെയാ?', log: [{ isLearner: false, text: opening.ml }] })).json();
  assert.deepEqual([answer.verdict, answer.better, answer.reply.ml], ['off_topic', null, opening.ml]);
  assert.match(answer.cue, /isn't about your ride/);
});

/** A ride with one twist. What the driver hears is given by its move, because the AI is pretend. */
async function ride(code: LanguageCode, twist: string, moves: string[]) {
  const log: { isLearner: boolean; text: string }[] = [{ isLearner: false, text: courseIn(code).moduleById(4)!.conversation[0]!.ml }];
  const turns = [];
  for (const [index, move] of moves.entries()) {
    answerWith(move === 'unclear' ? { ...driver('other'), verdict: 'unclear' } : move === 'station' ? driver('other', true) : driver(move));
    const learnerLine = courseIn(code).lineById(`4.${index + 1}`).ml;
    const answer = await (await sendTalk({ language: code, scene: fixed('auto'), twist, learnerLine, log })).json();
    log.push({ isLearner: true, text: learnerLine }, { isLearner: false, text: answer.reply.ml });
    turns.push(answer);
  }
  return turns;
}

test('every twist of the auto ride happens once, in lines of the course, and the ride can still be finished', async () => {
  const [talkedDown, onTheWay] = [['other', 'lower'], ['other', 'lower', 'left', 'other', 'stop']];
  const plans: Record<string, { moves: string[]; at: number; line: string }> = {
    'He says no to the first bargain': { moves: [...talkedDown, 'lower', 'left', 'stop'], at: 1, line: '4.8' },
    'He has no change': { moves: [...talkedDown, 'left', 'stop', 'digital'], at: 3, line: '3.7' },
    "There's a big traffic block near the station": { moves: onTheWay, at: 2, line: '4.14' },
    'It has started to rain': { moves: onTheWay, at: 2, line: '21.5' },
    'He wants to know where the learner is from': { moves: onTheWay, at: 2, line: '7.7' },
  };
  for (const { code } of languages) {
    const own = courseIn(code);
    const { twists } = own.assignments.find((one) => one.id === 'auto')!;
    assert.deepEqual([...twists].sort(), Object.keys(plans).sort(), code);
    for (const twist of twists) {
      const { moves: [, ...rest], at, line: id } = plans[twist]!;
      const turns = await ride(code, twist, ['station', ...rest]);
      const surprise = turns[at];
      assert.equal(surprise.reply.ml, own.lineById(id).ml, `${code}: ${twist}`);
      assert.ok(surprise.cue && surprise.suggestions.length, `${code}: ${twist} can be answered`);
      assert.equal(turns.filter((turn) => turn.cue === surprise.cue).length, 1, `${code}: ${twist} happens once`);
      assert.deepEqual(turns.map((turn) => turn.isGoalReached), turns.map((_, index) => index === turns.length - 1), `${code}: ${twist}`);
      assert.equal(turns.at(-1).reply.ml, own.lineById('1.4').ml, 'he says okay at the end, even to a new visitor');
    }
  }
});

test('the driver waits for an answer when they were unclear or talked about something else', async () => {
  const twist = 'He wants to know where the learner is from';
  const turns = await ride('ml', twist, ['station', 'lower', 'other', 'unclear', 'elsewhere', 'other']);
  assert.deepEqual(turns.map((turn) => turn.reply.ml).slice(2), ['7.7', '7.7', '7.7', '4.16'].map((id) => lineById(id).ml));
  assert.equal((await ride('ml', twist, ['station', 'lower', 'left', 'other', 'paid'])).at(-1).isGoalReached, true, 'thanking him at the station ends the ride');
  // "I'm from Mumbai" was once taken as off topic, because the AI wasn't told what he had just asked.
  const asked = (text: string) => questionFor({ scene: fixed('auto'), twist, log: [{ isLearner: false, text }], learnerLine: lineById('7.2').ml }).question.user;
  assert.match(asked(lineById('7.7').ml), /you just said .*Where are you from/);
  assert.doesNotMatch(asked(lineById('4.8').ml), /you just said/);
});

test('Talk uses the earlier fare and payment cards in context when available', async () => {
  const knownLines = ['1.4', '1.5', '2.2', '3.1', '3.3', '3.4', '3.6', '3.7', '5.1'];
  const lesson = moduleById(4)!;
  const log: { isLearner: boolean; text: string }[] = [];
  const say = async (id: string) => {
    const learnerLine = lineById(id).ml;
    const result = await (await sendTalk({ scene: fixed('auto'), knownLines, learnerLine, log })).json();
    log.push({ isLearner: true, text: learnerLine }, { isLearner: false, text: result.reply.ml });
    return result;
  };
  answerWith(driver('other', true), driver('price'), driver('lower'), driver('left'), driver('stop'), driver('digital'), driver('no_change'));
  assert.equal((await say('4.1')).suggestions[0].ml, lineById('3.1').ml);
  const price = await say('3.1');
  assert.equal(price.reply.ml, lesson.conversation[2]?.ml);
  assert.equal((await say('3.6')).isGoalReached, false);
  assert.equal((await say('4.4')).isGoalReached, false);
  const payment = await say('4.5');
  assert.equal(payment.reply.ml, lineById('3.6').ml);
  assert.equal(payment.suggestions[0].ml, lineById('3.3').ml);
  assert.equal(payment.isGoalReached, false);
  const change = await say('3.3');
  assert.ok(change.reply.ml.includes(lineById('3.7').ml));
  assert.equal(change.suggestions[0].ml, lineById('3.4').ml);
  assert.equal((await say('3.4')).isGoalReached, true);
  assert.equal(calls.sarvam, 7);
});

test('off-topic replies and untaught hints fall back to a matching lesson pair', async () => {
  const other = lineById('11.1');
  answerWith({ ...goodReply, reply: other, suggestions: [other] });
  const opening = await (await sendTalk({ scene: fixed('market'), stage: 'opening', learnerLine: null })).json();
  const dialogue = moduleById(10)!.conversation;
  assert.equal(opening.reply.ml, dialogue[0]?.ml);
  assert.equal(opening.suggestions[0].ml, dialogue[1]?.ml);
  assert.equal(calls.sarvam, 2);
});

const completedExchanges = (count: number) => Array.from({ length: count }, () => [
  { isLearner: false, text: goodReply.reply.ml }, { isLearner: true, text: lineById('1.1').ml },
]).flat();

test('a guided call goes on until its planned turns are used, and never beyond the limit', async () => {
  answerWith({ ...goodReply, reply: lineById('1.4'), suggestions: [], done: true }, goodReply);
  const result = await (await sendTalk({ scene: fixed('market'), log: [] })).json();
  assert.equal(result.isGoalReached, false);
  assert.ok(result.suggestions.length);
  assert.equal(calls.sarvam, 2);

  const hasMore = (part: Omit<Partial<TalkRequest>, 'scene'>) => questionFor({ knownLines: ['1.1', '1.3', '2.1', '5.1'], scene: fixed('market'), ...part }).hasMore;
  assert.equal(hasMore({ log: completedExchanges(4) }), true);
  assert.equal(hasMore({ log: completedExchanges(8) }), false);
  assert.equal(hasMore({ stage: 'closing' }), false);
});

test('a call in Talk can revisit early cards, but never a later module', () => {
  const knownLines = modules.flatMap((lesson) => lesson.lines.map((line) => line.id));
  const review = questionFor({ knownLines, scene: fixed('plan') });
  assert.ok(review.answers.some((line) => line.ml === lineById('4.5').ml));
  assert.ok(review.answers.some((line) => line.ml === lineById('25.1').ml));
  assert.ok(!review.answers.some((line) => line.ml === lineById('35.1').ml));
  assert.ok(review.question.system.includes(lineById('1.7').en));
});

test('after the example, one retry can choose a new listening card or close by meaning', async () => {
  const lesson = moduleById(10)!;
  const scene = fixed('market');
  const log = lesson.conversation.slice(0, -1).map((turn) => ({ isLearner: turn.who === 'you', text: turn.ml }));
  const fresh = questionFor({ scene, log }).partners.filter((one) => !log.some((said) => said.text === one.ml));
  answerWith({ ...goodReply, suggestions: [] }, { done: false, local: 1, hint: 1 });
  const more = await (await sendTalk({ scene, log })).json();
  assert.equal(more.reply.ml, fresh[0]?.ml);
  assert.equal(more.suggestions[0].ml, lineById('10.1').ml);
  assert.equal(more.isGoalReached, false);
  assert.equal(calls.sarvam, 2);
  answerWith({ ...goodReply, suggestions: [] }, { done: true, local: 0, hint: 0 });
  const closed = await (await sendTalk({ scene, log: [...log, ...completedExchanges(8)] })).json();
  assert.equal(closed.isGoalReached, true);
  assert.equal(closed.reply.ml, '');
  assert.equal(calls.sarvam, 4);
});

test('a useful unscripted turn never resets the module to its greeting', () => {
  const dialogue = moduleById(10)!.conversation;
  const log = [dialogue[0]!, lineById('1.6')].map((turn) => ({ isLearner: false, text: turn.ml }));
  const { step } = questionFor({ scene: fixed('market'), log });
  assert.equal(step?.reply.ml, dialogue[2]?.ml);
  assert.equal(step?.hint.ml, dialogue[3]?.ml);
});

test('a guided call can finish on a short statement without asking for another question', async () => {
  const reply = moduleById(10)!.conversation.find((turn) => turn.who === 'them' && !turn.ml.includes('?'));
  assert.ok(reply);
  answerWith({ ...goodReply, reply, suggestions: [], done: true });
  const result = await (await sendTalk({ scene: fixed('market'), log: completedExchanges(8) })).json();
  assert.equal(result.isGoalReached, true);
  assert.deepEqual(result.suggestions, []);
  assert.equal(calls.sarvam, 1);
});

test('a goal with an untaught closing ends on the learner instead of opening another topic', async () => {
  answerWith({ ...goodReply, reply: lineById('35.6'), done: true });
  const result = await (await sendTalk({ scene: fixed('market'), log: completedExchanges(8) })).json();
  assert.equal(result.isGoalReached, true);
  assert.equal(result.reply.ml, '');
  assert.equal(calls.sarvam, 1);
});

test('a single offer can settle the station and target fare together', async () => {
  answerWith(driver('lower', true));
  const scene = { kind: 'fixed', id: 'auto' };
  const learnerLine = [lineById('4.1').ml, lineById('3.6').ml].join(' ');
  const result = await (await sendTalk({ scene, learnerLine })).json();
  assert.equal(result.isGoalReached, false);
  assert.equal(result.suggestions[0].ml, lineById('4.4').ml);
  assert.equal(result.reply.ml, moduleById(4)?.conversation[4]?.ml);
  assert.equal(calls.sarvam, 1);
});

test('a learned price offer needs no question if its taught answer is available', async () => {
  const dialogue = moduleById(10)!.conversation;
  const offer = dialogue.findIndex((turn) => turn.who === 'them' && !turn.ml.includes('?'));
  const reply = dialogue[offer];
  const hint = dialogue[offer + 1];
  assert.ok(reply && hint && offer >= 0);
  answerWith({ ...goodReply, reply, suggestions: [hint] });
  const result = await (await sendTalk({ scene: fixed('market') })).json();
  assert.equal(result.reply.ml, reply.ml);
  assert.equal(calls.sarvam, 1);
});

test('being lost in a guided call brings the explanation, then the ride goes on from the same line', async () => {
  const opening = moduleById(4)!.conversation[0]!;
  const facts = { scene: fixed('auto'), log: [{ isLearner: false, text: opening.ml }], lastMeaning: opening.en };
  answerWith(driver('repeat'), helpAnswer);
  assert.equal((await (await sendTalk({ ...facts, learnerLine: 'എന്താ?' })).json()).help, 'explain');
  assert.equal(calls.sarvam, 2);
  const helpTalk = [{ isLearner: true, text: 'What?' }, { isLearner: false, text: 'It means: where to?' }];
  answerWith({ wants: 'replied', say: '' }, driver('other', true));
  assert.equal((await (await sendTalk({ ...facts, helpTalk, learnerLine: lineById('4.1').ml })).json()).reply.ml, moduleById(4)!.conversation[2]!.ml);
  answerWith({ wants: 'replied', say: '' }, { ...driver('other'), verdict: 'unclear' });
  assert.equal((await (await sendTalk({ ...facts, helpTalk, learnerLine: 'മഴ കസേര' })).json()).help, 'go_on');
});

test('a good turn asks the AI once', async () => {
  answerWith(goodReply);
  const response = await sendTalk();
  assert.equal(response.status, 200);
  assert.equal((await response.json()).reply.ro, 'chaaya veno?');
  assert.deepEqual(calls, { sarvam: 1, gemini: 0, prism: 1 });
});

test('the browser accepts every kind of answer the server gives', async () => {
  const log = [{ isLearner: false, text: 'ചായ വേണോ?' }];
  for (const [said, answers] of [['വേണ്ട', [goodReply]], ['മനസ്സിലായില്ല', [{ wants: 'explain', say: 'It means tea.' }]], ['മനസ്സിലായില്ല', [{ wants: 'go_on', say: '' }]], ['വേണ്ട', [{ blocked: true }]]] as const) {
    answerWith(...answers);
    assert.ok(isTalkAnswer(await (await sendTalk({ log, learnerLine: said })).json()));
  }
  assert.equal(isTalkAnswer({}), false);
});

test('a turn sent twice counts once', async () => {
  answerWith(goodReply);
  await Promise.all([sendTalk({ turnId: 'same' }), sendTalk({ turnId: 'same' })]);
  assert.equal(calls.sarvam, 1);
});

test('a broken answer is asked again, then goes to the backup, and never beyond two extra calls', async () => {
  answerWith('nonsense', goodReply);
  assert.equal((await sendTalk()).status, 200);
  assert.deepEqual(calls, { sarvam: 2, gemini: 0, prism: 1 });
  Object.assign(calls, { sarvam: 0, gemini: 0, prism: 0 });
  answerWith('nonsense');
  assert.equal((await sendTalk()).status, 502);
  assert.deepEqual(calls, { sarvam: 2, gemini: 1, prism: 1 });
});

test('when the main AI is down or slow, the backup answers', async () => {
  for (const trouble of [503, 'slow'] as const) {
    Object.assign(calls, { sarvam: 0, gemini: 0, prism: 0 });
    answerWith(trouble, goodReply);
    assert.equal((await sendTalk()).status, 200);
    assert.deepEqual(calls, { sarvam: 1, gemini: 1, prism: 1 });
  }
});

test('an AI that takes too long gets company, and the first good answer counts', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  answerWith('asleep', goodReply);
  const response = sendTalk();
  for (let step = 0; step < 20; step++) await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, { sarvam: 1, gemini: 0, prism: 1 }, 'the backup is not asked too early');
  t.mock.timers.tick(timeouts.thinkMs / 2);
  assert.equal((await response).status, 200);
  assert.deepEqual(calls, { sarvam: 1, gemini: 1, prism: 1 });
});

test('slow hearing and a slow voice are each sent once more', async () => {
  for (const [route, body, headers] of [
    [hearRoute, new Blob(['sound']), { 'content-type': 'audio/webm' }], [speakRoute, JSON.stringify({ language: 'ml', text: 'ചായ', voice: 'female' }), {}],
  ] as const) {
    answerWith();
    const working = globalThis.fetch;
    let sent = 0;
    globalThis.fetch = async (...asked) => {
      if (++sent === 1) throw new DOMException('Too slow', 'TimeoutError');
      return working(...asked);
    };
    assert.equal((await send(route, body, headers)).status, 200);
    assert.equal(sent, 2);
  }
});

const saidLikeABook = { learnerLine: 'എനിക്ക് ചായ വേണ്ട' };
test('a line is called bookish only when Prism hears a book and there is a more everyday way to say it', async () => {
  const everyday = { ...goodReply, they_meant: "I don't want tea", better: line('ചായ വേണ്ട', 'chaaya venda', "I don't want tea"), reply: line('പിന്നെ എന്താ വേണ്ടേ?') };
  const verdictOf = async (sure: number | 'down', said: object) => {
    bookish = sure;
    answerWith(said);
    const { verdict, better } = await (await sendTalk(saidLikeABook)).json();
    return [verdict, better?.ml ?? null];
  };
  assert.deepEqual(await verdictOf(0.9, everyday), ['textbook', 'ചായ വേണ്ട']);
  assert.deepEqual(await verdictOf(0.6, everyday), ['natural', null]);
  assert.deepEqual(await verdictOf('down', everyday), ['natural', null], 'our failure is never their mistake');
  assert.deepEqual(await verdictOf(0.9, { ...everyday, better: line(saidLikeABook.learnerLine) }), ['natural', null], 'nothing better to offer');
  assert.deepEqual(await verdictOf(0.1, { ...everyday, verdict: 'textbook' }), ['natural', null], 'Prism is sure it is everyday');
  assert.deepEqual(await verdictOf(0.1, { ...everyday, verdict: 'too_long' }), ['too_long', 'ചായ വേണ്ട']);
});

test('a correction never repeats the other person, or turns to someone else', async () => {
  const wrong = { ...goodReply, verdict: 'textbook', they_meant: 'I want one biryani', reply: line('ബിരിയാണി പറയട്ടെ? ശരി') };
  for (const better of [line('ബിരിയാണി പറയട്ടെ?', 'x', 'Shall I order biryani?'), line('നിനക്ക് ബിരിയാണി വേണം', 'x', 'You want biryani'), line('ഒരു ബിരിയാണിയോ', 'x', 'One biryani?')]) {
    answerWith({ ...wrong, better });
    const answer = await (await sendTalk(saidLikeABook)).json();
    assert.deepEqual([answer.verdict, answer.better], ['natural', null], 'with nothing better to show, it costs nothing');
  }
});

test('in their own situation the other person holds back, and has news on the second turn', async () => {
  const own = { kind: 'own', scene: { person: 'Suresh, your landlord', place: 'the door', goal: 'Get one more week to pay the rent', others: 'Nobody', tone: 'shop', voice: 'male', twists: [] } };
  const asked: string[] = [];
  const askWith = async (turns: number, scene: object) => {
    answerWith(goodReply);
    const working = globalThis.fetch;
    globalThis.fetch = async (address, options) => {
      if (String(address).includes('chat')) asked.push(JSON.parse(String(options?.body)).messages[1].content);
      return working(address, options);
    };
    const log = Array.from({ length: turns }, (_, index) => [{ isLearner: false, text: `ചോദ്യം ${index}?` }, { isLearner: true, text: 'ആ' }]).flat();
    assert.equal((await sendTalk({ scene, twist: 'He is late for a wedding', log })).status, 200);
    return asked.at(-1) ?? '';
  };
  const [holdsBack, news] = [/never offer it/, /late for a wedding/];
  const first = await askWith(0, own);
  assert.match(first, holdsBack);
  assert.doesNotMatch(first, news);
  assert.match(await askWith(1, own), news);
  assert.doesNotMatch(await askWith(3, own), holdsBack);
  assert.doesNotMatch(await askWith(1, { kind: 'fixed', id: '1' }), holdsBack, "a beginner's call stays easy");
});

test('a failed turn can be tried again with the same id', async () => {
  answerWith(503);
  assert.equal((await sendTalk({ turnId: 'again' })).status, 502);
  answerWith(goodReply);
  assert.equal((await sendTalk({ turnId: 'again' })).status, 200);
});

test('a repeated line is asked for once more, then a course line is used', async () => {
  answerWith(goodReply);
  const response = await sendTalk({ log: [{ isLearner: false, text: 'ചായ വേണോ?' }] });
  const { reply } = await response.json();
  assert.notEqual(reply.ml, 'ചായ വേണോ?');
  assert.ok(calls.sarvam <= 3);
});

test('a reply with nothing to answer is asked again, and the first verdict stays', async () => {
  answerWith({ ...goodReply, verdict: 'textbook', better: line('മതി', 'mathi', "That's enough"), reply: line('ശരി', 'shari', 'Okay') }, goodReply);
  const answer = await (await sendTalk()).json();
  assert.equal(answer.verdict, 'textbook');
  assert.equal(answer.reply.ro, 'chaaya veno?');
  assert.equal(calls.sarvam, 2);
});

test('an English answer is always judged as English', () => {
  const english = readTalk(course, { ...goodReply, language: 'english' });
  assert.ok(english && !english.isBlocked && english.verdict === 'english');
});

const helpAnswer = { wants: 'explain', say: 'It means "Want tea?" ചായ is tea and വേണോ is do you want.' };
const talkedTo = { log: [{ isLearner: false, text: 'ചായ വേണോ?' }], lastMeaning: 'Want tea?' };

test('a clear call for help asks the AI once, and gets an explanation that ends with "shall we go?"', async () => {
  for (const learnerLine of ['മനസ്സിലായില്ല', "Sorry, I didn't understand what you said just now"]) {
    calls.sarvam = 0;
    answerWith({ ...helpAnswer, say: `${helpAnswer.say} പോവാം?` });
    const answer = await (await sendTalk({ ...talkedTo, learnerLine })).json();
    assert.equal(answer.help, 'explain');
    assert.match(answer.said.ml, /^It means [^പ]*you want\. പോവാം\?$/, 'asked once, not twice');
    assert.doesNotMatch(answer.said.ro, /[\u0d00-\u0d7f]/);
    assert.equal(calls.sarvam, 1);
  }
  answerWith(goodReply);
  const story = await (await sendTalk({ ...talkedTo, learnerLine: 'ആദ്യം വന്നപ്പോൾ എനിക്ക് ഇവിടെ ഒരു വാക്കും മനസ്സിലായില്ല' })).json();
  assert.equal(story.help, null);
});

test('an explanation never teaches a word that nobody said', async () => {
  answerWith({ wants: 'explain', say: 'It means: Want tea? ചത്ത means dead, ചായ is tea, വേണോ is do you want.' });
  const { said } = await (await sendTalk({ ...talkedTo, learnerLine: 'മനസ്സിലായില്ല' })).json();
  assert.equal(said.ml, 'It means: Want tea? ചായ is tea, വേണോ is do you want. പോവാം?');
  answerWith({ wants: 'explain', say: 'ചത്ത means dead.' });
  const other = await (await sendTalk({ ...talkedTo, learnerLine: 'മനസ്സിലായില്ല' })).json();
  assert.equal(other.said.ml, 'It means: Want tea? പോവാം?');
});

test('help the code misses is caught by the AI, and never costs more than two extra calls', async () => {
  answerWith({ ...goodReply, confused: true }, helpAnswer);
  assert.equal((await (await sendTalk({ ...talkedTo, learnerLine: 'എന്താ?' })).json()).help, 'explain');
  assert.equal(calls.sarvam, 2);
  Object.assign(calls, { sarvam: 0, gemini: 0, prism: 0 });
  answerWith({ ...goodReply, confused: true }, 'nonsense');
  await sendTalk({ ...talkedTo, learnerLine: 'എന്താ?' });
  assert.ok(calls.sarvam + calls.gemini <= 3);
});

test('during help the learner can go on, or answer the line itself', async () => {
  const helpTalk = [{ isLearner: true, text: 'What?' }, { isLearner: false, text: `${helpAnswer.say} പോവാം?` }];
  answerWith({ wants: 'go_on', say: '' });
  assert.equal((await (await sendTalk({ ...talkedTo, helpTalk, learnerLine: 'I got it now' })).json()).help, 'go_on');
  assert.equal(calls.sarvam, 1);
  answerWith({ wants: 'replied', say: '' }, { ...goodReply, reply: line('പാല് മതിയോ?') });
  const answer = await (await sendTalk({ ...talkedTo, helpTalk, learnerLine: 'വേണ്ട' })).json();
  assert.deepEqual([answer.help, answer.verdict], [null, 'natural']);
  assert.equal(calls.sarvam, 3);
  answerWith({ wants: 'replied', say: '' }, { ...goodReply, language: 'english', verdict: 'english' });
  assert.equal((await (await sendTalk({ ...talkedTo, helpTalk, learnerLine: 'how do I answer' })).json()).help, 'go_on', 'the talk never moves on by mistake');
});

test('a stage call asks once more when a line has too many untaught words', async () => {
  const hard = { ...goodReply, reply: line('പരിതസ്ഥിതി സങ്കീർണ്ണമാണോ?') };
  answerWith(hard, goodReply);
  const scene = { kind: 'fixed', id: '6' };
  assert.equal((await (await sendTalk({ scene })).json()).reply.ro, 'chaaya veno?');
  assert.equal(calls.sarvam, 2);
  Object.assign(calls, { sarvam: 0, gemini: 0, prism: 0 });
  answerWith(hard);
  assert.equal((await sendTalk({ scene })).status, 200, 'a hard line is better than no line');
  assert.deepEqual(calls, { sarvam: 2, gemini: 0, prism: 1 });
});

test('only the end of a stage has a call, plus the one for skipping ahead', () => {
  const open = Array.from({ length: 35 }, (_, index) => index + 1).filter((id) => sceneById(String(id)));
  assert.deepEqual(open, [1, ...stageCalls.keys()]);
  assert.deepEqual([...stageCalls.keys()], [6, 13, 20, 29, 35]);
});

test('lines with letters from another script are not used', () => {
  assert.equal(readTalk(course, { ...goodReply, reply: line('എ几点 തുടങ്ങും?') }), null);
  const fixed = readTalk(course, { ...goodReply, reply: line('വേണ്ട', 'vеnda') });
  assert.ok(fixed && !fixed.isBlocked && fixed.reply.ro === 'venda');
});

test('hearing and speaking are one call each', async () => {
  answerWith();
  const heard = await send(hearRoute, new Blob(['sound']), { 'content-type': 'audio/webm;codecs=opus' });
  assert.deepEqual(await heard.json(), { text: 'വേണ്ട' });
  const spoken = await send(speakRoute, JSON.stringify({ language: 'ml', text: 'വേണ്ട', voice: 'female' }));
  assert.equal(spoken.headers.get('content-type'), 'audio/mpeg');
  assert.equal(calls.sarvam, 2);
});

const typedScene = { person: 'Rajan, your landlord', place: 'home', goal: 'Get a week', others: 'Nobody', tone: 'shop', voice: 'male', twists: ['He is late'], blocked: false };
test('a typed situation asks the AI once', async () => {
  answerWith(typedScene);
  const answer = await makeScene(course, 'rent');
  assert.equal(answer.isBlocked, false);
  assert.equal(calls.sarvam, 1);
});

const reportRequest = {
  language: 'ml',
  scene: { kind: 'fixed', id: '1' }, isGoalReached: true,
  lines: [{ isLearner: false, text: 'ചായ വേണോ?', verdict: null, better: '' }, { isLearner: true, text: 'നന്ദി', verdict: 'textbook', better: 'thanks' },
    { isLearner: true, text: 'വേണ്ട', verdict: 'natural', better: '' }, { isLearner: true, text: 'മഴ കസേര', verdict: 'unclear', better: '' }],
};
const goodReport = { summary: 'You kept it going.', went_well: [{ number: 2, text: 'Praise for a textbook line' }, { number: 3, text: 'You said venda.' }], work_on: ['too_long', 'Say it in Malayalam before asking for help', 'Less നന്ദി'], try_next: 'Say "thanks".', meanings: [{ number: 1, en: 'Not theirs' }, { number: 2, en: 'Thank you' }, { number: 4, en: 'Made up' }, { number: 9, en: 'No such line' }] };
const sendReport = (part: object = {}) => send(reportRoute, JSON.stringify({ ...reportRequest, reportId: `report ${++turn}`, ...part }));

test('a report asks the AI once, even when it is sent twice', async () => {
  answerWith(goodReport);
  const [first] = await Promise.all([sendReport({ reportId: 'same' }), sendReport({ reportId: 'same' })]);
  const report = await first.json();
  assert.equal(calls.sarvam, 1);
  assert.deepEqual(report.meanings, [{ index: 1, en: 'Thank you' }], 'only real learner lines get a meaning');
  assert.deepEqual(report.wentWell, ['You said venda.'], 'praise needs a natural line');
  assert.deepEqual(report.workOn, ['Less nandi'], 'script is spelled out');
});

test('a report that fails says so, and a call without the learner costs nothing', async () => {
  answerWith(503);
  assert.equal((await sendReport()).status, 502);
  assert.deepEqual(calls, { sarvam: 1, gemini: 1, prism: 0 });
  Object.assign(calls, { sarvam: 0, gemini: 0, prism: 0 });
  assert.equal((await sendReport({ lines: reportRequest.lines.slice(0, 1) })).status, 400);
  assert.deepEqual(calls, { sarvam: 0, gemini: 0, prism: 0 });
});

test('bad input is refused before it costs anything', async () => {
  answerWith(goodReply);
  assert.equal((await send(talkRoute, 'not json')).status, 400);
  assert.equal((await sendTalk({ learnerLine: 'x'.repeat(301) })).status, 400);
  assert.equal((await sendTalk({ scene: { kind: 'fixed', id: '99' } })).status, 400);
  assert.equal((await sendTalk({ turnsLeft: 'many' })).status, 400);
  assert.equal((await send(talkRoute, 'x'.repeat(50_000))).status, 413);
  assert.equal((await send(hearRoute, 'x', { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await send(hearRoute, new Uint8Array(2_000_001), { 'content-type': 'audio/webm' })).status, 413);
  assert.equal((await send(hearRoute, '', { 'content-type': 'audio/webm' })).status, 400);
  assert.equal((await send(speakRoute, JSON.stringify({ language: 'ml', text: 'x', voice: 'robot' }))).status, 400);
  assert.equal((await send(talkRoute, JSON.stringify(request), { origin: 'https://elsewhere.example' })).status, 403);
  assert.deepEqual(calls, { sarvam: 0, gemini: 0, prism: 0 });
});

test('failures never print a key or what the learner said', async () => {
  answerWith(503);
  const response = await sendTalk({ learnerLine: 'രഹസ്യം' });
  const everything = printed.join('\n') + (await response.text());
  assert.ok(printed.length > 0);
  assert.doesNotMatch(everything, /pretend-|രഹസ്യം/);
});

const scriptOf = { ml: 'Malayalam', te: 'Telugu', ta: 'Tamil', kn: 'Kannada', hi: 'Devanagari' };
for (const { code, name } of languages) test(`${name}: every instruction is in ${name} only, and so are the voice and the hearing`, async () => {
  const own = courseIn(code);
  const spoken = own.lineById('5.4');
  const sent: { address: string; body: unknown }[] = [];
  const answerAndNote = (answer: Answer) => {
    answerWith(answer);
    const pretend = globalThis.fetch;
    globalThis.fetch = (address, options) => {
      sent.push({ address: String(address), body: options?.body });
      return pretend(address, options);
    };
  };
  // Its own visitor, so the five languages don't use up one visitor's requests.
  const from = { 'x-forwarded-for': `visitor ${code}`, 'x-real-ip': `visitor ${code}` };
  const ask = (route: typeof talkRoute, body: object) => send(route, JSON.stringify({ ...body, language: code }), from);
  // One answer that fits every kind of question: a chat, a driver, an order and a call for help.
  answerAndNote({ ...goodReply, ...driver('other'), ...orderMeaning('none'), wants: 'explain', say: 'It asks where to.', language: name.toLowerCase(), reply: spoken, words: [], suggestions: [own.lineById('1.1')] });
  const asked: Promise<Response>[] = [];
  for (const id of ['1', '6', '35', ...guidedIds]) for (const learnerLine of [null, own.lineById('4.1').ml, own.lineById('2.1').ml]) {
    asked.push(ask(talkRoute, { ...request, turnId: `turn ${++turn}`, scene: fixed(id), learnerLine, stage: learnerLine ? 'middle' : 'opening', lastMeaning: 'Where to?', log: learnerLine ? [{ isLearner: false, text: own.lineById('25.6').ml }] : [] }));
  }
  for (const response of await Promise.all(asked)) assert.equal(response.status, 200, printed.join());
  answerAndNote(goodReport);
  assert.equal((await ask(reportRoute, { ...reportRequest, reportId: code, lines: [{ isLearner: true, text: spoken.ml, verdict: 'natural', better: '' }] })).status, 200);
  answerAndNote(typedScene);
  await makeScene(own, 'rent');
  const chats = sent.filter(({ address }) => address.includes('chat'));
  assert.ok(chats.length >= 20);
  const others = languages.filter((one) => one.code !== code);
  const foreign = new RegExp(`${others.map((one) => `\\p{Script=${scriptOf[one.code]}}|\\b${one.name}\\b`).join('|')}|\\{\\w+\\}`, 'u');
  for (const { body } of chats) assert.equal(foreign.exec(JSON.parse(String(body)).messages.map((one: { content: string }) => one.content).join('\n'))?.[0], undefined);

  sent.length = 0;
  for (const voice of ['female', 'male'] as const) assert.equal((await ask(speakRoute, { text: spoken.ml, voice })).status, 200);
  assert.equal((await send(hearRoute, new Blob([`sound ${code}`]), { ...from, 'content-type': 'audio/webm' }, code)).status, 200);
  const [female, male, heard] = sent.map(({ body }) => body);
  assert.deepEqual([female, male].map((body) => { const { speaker, target_language_code: target } = JSON.parse(String(body)); return [speaker, target]; }), [[speakers[code].female, own.language.sarvamCode], [speakers[code].male, own.language.sarvamCode]]);
  assert.equal((heard as FormData).get('language_code'), own.language.sarvamCode);
});

test('a language we don\'t teach is refused before it costs anything', async () => {
  answerWith(goodReply);
  for (const language of ['fr', '', 'constructor', undefined]) {
    assert.equal((await sendTalk({ language })).status, 400);
    assert.equal((await sendReport({ language })).status, 400);
    assert.equal((await send(speakRoute, JSON.stringify({ language, text: 'x', voice: 'female' }))).status, 400);
  }
  assert.equal((await send(hearRoute, new Blob(['sound']), { 'content-type': 'audio/webm' }, 'fr')).status, 400);
  assert.deepEqual(calls, { sarvam: 0, gemini: 0, prism: 0 });
  assert.equal(firstLanguage, 'ml');
});

test('a Hindi full stop never reaches the line in English letters', () => {
  const hindi = courseIn('hi');
  assert.equal(hindi.toLatin('अच्छा।').at(-1), '.');
  const answer = readTalk(hindi, { ...goodReply, language: 'hindi', words: [], suggestions: [], reply: line('अच्छा, बताओ।', 'accha, batao।', 'Good, tell me.') });
  assert.ok(answer && !answer.isBlocked);
  assert.doesNotMatch(answer.reply.ro, /।/);
});
