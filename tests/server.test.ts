import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { POST as hearRoute } from '../app/api/hear/route.ts';
import { POST as reportRoute } from '../app/api/report/route.ts';
import { POST as speakRoute } from '../app/api/speak/route.ts';
import { POST as talkRoute } from '../app/api/talk/route.ts';
import { assignments, modules, moduleById, lineById } from '../lib/course.ts';
import { makeScene, questionFor, readTalk } from '../lib/server/talk.ts';

const line = (ml: string, ro = 'x', en = 'x') => ({ ml, ro, en });
const goodReply = { language: 'malayalam', book_words: '', verdict: 'natural', better: line('', ''), reply: line('ചായ വേണോ?', 'chaaya veno?', 'Want tea?'), new_word: line('', ''), suggestions: [line('ആ', 'aa', 'Yes')], done: false, blocked: false };
const request = {
  turnId: 'one', scene: { kind: 'fixed', id: '1' }, twist: '', log: [], learnerLine: 'വേണ്ട', stage: 'middle', turnsLeft: 8,
  level: 'normal', knownLines: ['1.1'], missedWords: [], lastOpenings: [],
};
type Answer = object | number | 'slow' | 'nonsense';
const calls: { sarvam: number; gemini: number } = { sarvam: 0, gemini: 0 };
const madeUp = 'pretend-only';
const realFetch = globalThis.fetch;
const realWarn = console.warn;
const realError = console.error;
let printed: string[] = [];

/** A pretend internet. Each AI question gets the next answer; the last one repeats. */
function answerWith(...answers: Answer[]) {
  let index = 0;
  globalThis.fetch = async (address, options) => {
    const isGemini = String(address).includes('google');
    calls[isGemini ? 'gemini' : 'sarvam']++;
    if (String(address).endsWith('speech-to-text')) return Response.json({ transcript: 'വേണ്ട' });
    if (String(address).endsWith('text-to-speech')) return Response.json({ audios: [Buffer.from('sound').toString('base64')] });
    const answer = answers[Math.min(index++, answers.length - 1)];
    if (typeof answer === 'number') return new Response('down', { status: answer });
    if (answer === 'slow') throw new DOMException('Too slow', 'TimeoutError');
    assert.ok(options?.signal, 'every outside call has a time limit');
    const text = answer === 'nonsense' ? 'I think...' : JSON.stringify(answer);
    return Response.json(isGemini ? { candidates: [{ content: { parts: [{ text }] } }] } : { choices: [{ message: { content: text } }] });
  };
}
const send = (route: (request: Request) => Promise<Response>, body: BodyInit, headers: Record<string, string> = {}) =>
  route(new Request('http://localhost/api/x', { method: 'POST', body, headers: { host: 'localhost', ...headers } }));
let turn = 0;
const sendTalk = (part: object = {}) => send(talkRoute, JSON.stringify({ ...request, turnId: `turn ${++turn}`, ...part }));

beforeEach(() => {
  Object.assign(calls, { sarvam: 0, gemini: 0 });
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

test('practice stays in its module and Talk adds only earlier learned lines', () => {
  const facts = {
    ...request, twist: 'Where are you from?', missedWords: ['unknown_progress_entry'], knownLines: ['1.1', '3.6', '5.1'],
    stage: 'middle' as const, level: 'normal' as const,
  };
  const prompt = (id: string) => questionFor({ ...facts, scene: { kind: 'fixed', id } }).question.system;
  const practice = prompt('4');
  const talk = prompt('auto');
  for (const system of [practice, talk]) {
    assert.ok(system.includes(lineById('4.1').ml));
    assert.ok(system.includes(moduleById(4)!.conversation[4]!.ml));
    assert.ok(!system.includes(facts.twist) && !system.includes('unknown_progress_entry'));
    assert.ok(!system.includes(lineById('5.1').ro));
    assert.ok(!system.includes(lineById('3.1').ro));
    assert.doesNotMatch(system, /\{\w+\}/);
    assert.ok(!system.includes('Carry on chatting'));
  }
  for (const id of ['1.1', '3.6']) {
    assert.ok(!practice.includes(lineById(id).ml + ' | ' + lineById(id).ro + ' | ' + lineById(id).en));
    assert.ok(talk.includes(lineById(id).ml + ' | ' + lineById(id).ro + ' | ' + lineById(id).en));
  }
});

test('every fixed scene supplies a complete prompt and at least one available learner line', () => {
  for (const id of [...modules.map((one) => String(one.id)), ...assignments.map((one) => one.id)]) {
    const facts = { ...request, scene: { kind: 'fixed' as const, id }, stage: 'opening' as const, level: 'normal' as const, learnerLine: null };
    const { question, answers, step } = questionFor(facts);
    assert.doesNotMatch(question.system, /\{\w+\}/);
    assert.ok(step, id);
    assert.ok(answers.some((line) => line.ml === step.hint.ml), id);
    assert.ok(question.system.includes(step.reply.ml), id);
  }
});

const driver = (move: string, station = false) => ({ verdict: 'natural', station, move, blocked: false });
const fixed = (id: string) => ({ kind: 'fixed' as const, id });

const orderMeaning = (item: string, detail = 'none', move = 'other') => ({
  item, detail, move, verdict: 'natural', blocked: false,
});

function counterCall(id: '5' | 'chai', knownLines: string[] = []) {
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

test('tea and food prompts contain only their own course examples', () => {
  const facts = { ...request, knownLines: ['1.3', '3.2'], stage: 'opening' as const, level: 'normal' as const, learnerLine: null };
  const tea = questionFor({ ...facts, scene: fixed('chai') });
  const food = questionFor({ ...facts, scene: fixed('5') });
  const sample = assignments.find((one) => one.id === 'chai')!.sampleTalk!;
  for (const turn of sample.turns.slice(1)) {
    assert.ok(tea.question.system.includes(turn.says.ml));
    assert.ok(!food.question.system.includes(turn.says.ml));
  }
  assert.ok(!tea.question.system.includes(moduleById(5)!.conversation[2]!.ml));
  assert.ok(!tea.answers.some((hint) => hint.ml === lineById('5.1').ml));
  assert.ok(!food.answers.some((hint) => hint.ml === lineById('1.3').ml));
});

test('a takeaway request or a false done flag on its own is never a lunch order', async () => {
  const say = counterCall('5');
  answerWith({ ...orderMeaning('none', 'parcel'), done: true }, orderMeaning('none', 'none', 'price'));
  await say(null);
  assert.equal((await say(lineById('5.5'))).isGoalReached, false);
  assert.equal((await say(lineById('3.1'))).isGoalReached, false);
});

test('food practice covers all five speaking cards and never loops on Anything else', async () => {
  const say = counterCall('5', ['1.5', '3.1', '3.3']);
  const lesson = moduleById(5)!;
  answerWith(orderMeaning('none', 'none', 'menu'), orderMeaning('none', 'none', 'veg'),
    orderMeaning('meal'), orderMeaning('none', 'none', 'mild'), orderMeaning('none', 'parcel'));
  const prompts = new Set<string>();
  let turn = await say(null);
  for (const id of ['5.2', '5.3', '5.1', '5.4', '5.5']) {
    assert.equal(turn.isGoalReached, false, id);
    assert.equal(turn.suggestions[0].ml, lineById(id).ml);
    assert.ok(!prompts.has(turn.reply.ml), turn.reply.en);
    prompts.add(turn.reply.ml);
    turn = await say(lineById(id));
  }
  assert.ok(prompts.has(lineById('5.8').ml));
  assert.ok(prompts.has(lesson.conversation[2]!.ml));
  assert.equal(turn.isGoalReached, true);
  assert.deepEqual(turn.suggestions, []);
  assert.equal(calls.sarvam, 5);
});

test('asking the lunch price advances to packing without repeating the question', async () => {
  const say = counterCall('5');
  answerWith(orderMeaning('meal'), orderMeaning('none', 'none', 'price'), orderMeaning('none', 'parcel'));
  await say(null);
  const order = await say(lineById('5.1'));
  const next = await say(moduleById(5)!.conversation[5]!);
  assert.notEqual(order.reply.ml, next.reply.ml);
  assert.equal(next.suggestions[0].ml, lineById('5.5').ml);
  assert.equal(next.isGoalReached, false);
  assert.equal((await say(lineById('5.5'))).isGoalReached, true);
});

test('the tea assignment follows the tea example and checks both the quantity and sugar split', async () => {
  const say = counterCall('chai', ['1.3', '2.2', '3.2', '3.3', '3.4', '3.7']);
  const sample = assignments.find((scene) => scene.id === 'chai')!.sampleTalk!;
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
  const sample = assignments.find((scene) => scene.id === 'chai')!.sampleTalk!;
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
  const sample = assignments.find((scene) => scene.id === 'chai')!.sampleTalk!;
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
  assert.deepEqual(calls, { sarvam: 3, gemini: 1 });
});

test('a direct combined tea order can skip questions the learner already answered', async () => {
  const say = counterCall('chai');
  const sample = assignments.find((scene) => scene.id === 'chai')!.sampleTalk!;
  const spoken = sample.turns.slice(0, 2).map((turn) => turn.options.find((one) => one.verdict === 'natural')!.ml);
  answerWith(orderMeaning('two_teas', 'one_without', 'price'));
  const turn = await say({ ml: spoken.join(' ') });
  assert.equal(turn.isGoalReached, true);
  assert.equal(turn.reply.ml, sample.goodbye.ml);
  assert.equal(calls.sarvam, 1);
});

test('the fare is one step. Both rides continue through the turn and the stop', async () => {
  const lesson = moduleById(4)!;
  for (const id of ['4', 'auto']) {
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
  answerWith(driver('other', true), driver('price'), driver('repeat'), driver('lower'), driver('left'), driver('stop'), driver('digital'), driver('no_change'));
  assert.equal((await say('4.1')).suggestions[0].ml, lineById('3.1').ml);
  const price = await say('3.1');
  assert.equal(price.reply.ml, lesson.conversation[2]?.ml);
  assert.equal((await say('2.2')).reply.ml, price.reply.ml);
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
  assert.equal(calls.sarvam, 8);
});

test('off-topic replies and untaught hints fall back to a matching lesson pair', async () => {
  const other = lineById('5.1');
  answerWith({ ...goodReply, reply: other, suggestions: [other] });
  const opening = await (await sendTalk({ stage: 'opening', learnerLine: null })).json();
  const dialogue = moduleById(1)!.conversation;
  assert.equal(opening.reply.ml, dialogue[0]?.ml);
  assert.equal(opening.suggestions[0].ml, dialogue[1]?.ml);
  assert.equal(calls.sarvam, 2);
});

const completedExchanges = (count: number) => Array.from({ length: count }, () => [
  { isLearner: false, text: goodReply.reply.ml }, { isLearner: true, text: lineById('1.1').ml },
]).flat();

test('fixed calls protect practice opportunities and make room for earlier learned cards', async () => {
  const early = { ...goodReply, reply: lineById('1.4'), suggestions: [], done: true };
  answerWith(early, goodReply);
  const result = await (await sendTalk({ log: [] })).json();
  assert.equal(result.isGoalReached, false);
  assert.ok(result.suggestions.length);
  assert.equal(calls.sarvam, 2);

  const facts = { ...request, stage: 'middle' as const, level: 'normal' as const, knownLines: ['1.1', '1.3', '2.1', '5.1'] };
  const practice = questionFor({ ...facts, scene: fixed('5'), log: completedExchanges(4) });
  assert.equal(practice.hasMore, false);
  const talk = questionFor({ ...facts, scene: fixed('chai'), log: completedExchanges(4) });
  assert.equal(talk.hasMore, true);
  assert.ok(talk.question.system.includes(lineById('1.3').en));
  assert.equal(questionFor({ ...facts, scene: fixed('chai'), log: completedExchanges(7) }).hasMore, false);
  assert.equal(questionFor({ ...facts, scene: fixed('5'), stage: 'closing' }).hasMore, false);
});

test('course-only practice never adds review words even with full progress, but Talk can revisit early cards', () => {
  const knownLines = modules.flatMap((lesson) => lesson.lines.map((line) => line.id));
  const facts = { ...request, knownLines, stage: 'middle' as const, level: 'normal' as const };
  const isolated = questionFor({ ...facts, scene: fixed('25') });
  const review = questionFor({ ...facts, scene: fixed('plan') });
  assert.ok(!isolated.answers.some((line) => line.ml === lineById('4.5').ml));
  assert.ok(review.answers.some((line) => line.ml === lineById('4.5').ml));
  assert.ok(review.answers.some((line) => line.ml === lineById('25.1').ml));
  assert.ok(!review.answers.some((line) => line.ml === lineById('35.1').ml));
  assert.ok(review.question.system.includes(lineById('1.7').en));
  assert.ok(!isolated.question.system.includes(lineById('1.7').ro + ' | ' + lineById('1.7').en));
});

test('after the example, one retry can choose a new listening card or close by meaning', async () => {
  const lesson = moduleById(1)!;
  const log = lesson.conversation.slice(0, -1).map((turn) => ({ isLearner: turn.who === 'you', text: turn.ml }));
  answerWith({ ...goodReply, suggestions: [] }, { done: false, local: 1, hint: 1 });
  const more = await (await sendTalk({ log })).json();
  assert.equal(more.reply.ml, lineById('1.6').ml);
  assert.equal(more.suggestions[0].ml, lineById('1.1').ml);
  assert.equal(more.isGoalReached, false);
  assert.equal(calls.sarvam, 2);
  answerWith({ ...goodReply, suggestions: [] }, { done: true, local: 0, hint: 0 });
  const closed = await (await sendTalk({ log: [...log, ...completedExchanges(2)] })).json();
  assert.equal(closed.isGoalReached, true);
  assert.equal(closed.reply.ml, '');
  assert.equal(calls.sarvam, 4);
});

test('a useful unscripted turn never resets the module to its greeting', () => {
  const dialogue = moduleById(1)!.conversation;
  const log = [dialogue[0]!, lineById('1.7')].map((turn) => ({ isLearner: false, text: turn.ml }));
  const facts = { ...request, scene: fixed('1'), log, stage: 'middle' as const, level: 'normal' as const };
  const { step } = questionFor(facts);
  assert.equal(step?.reply.ml, dialogue[2]?.ml);
  assert.equal(step?.hint.ml, dialogue[3]?.ml);
});

test('practice supplies all speaking and listening cards for every lesson', () => {
  for (const lesson of modules) {
    const facts = { ...request, scene: fixed(String(lesson.id)), knownLines: ['1.1', '3.6', '4.1'], stage: 'opening' as const, level: 'normal' as const, learnerLine: null };
    const { question } = questionFor(facts);
    for (const card of lesson.lines) assert.ok(question.system.includes(card.ml), card.id);
  }
});

test('a fixed call can finish on a short statement without asking for another question', async () => {
  answerWith({ ...goodReply, reply: lineById('1.4'), suggestions: [], done: true });
  const result = await (await sendTalk({ log: completedExchanges(4) })).json();
  assert.equal(result.isGoalReached, true);
  assert.deepEqual(result.suggestions, []);
  assert.equal(calls.sarvam, 1);
});

test('a goal with an untaught closing ends on the learner instead of opening another topic', async () => {
  answerWith({ ...goodReply, reply: lineById('5.6'), done: true });
  const result = await (await sendTalk({ log: completedExchanges(4) })).json();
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
  const dialogue = moduleById(3)!.conversation;
  const offer = dialogue.findIndex((turn) => turn.who === 'them' && !turn.ml.includes('?'));
  const reply = dialogue[offer];
  const hint = dialogue[offer + 1];
  assert.ok(reply && hint && offer >= 0);
  answerWith({ ...goodReply, reply, suggestions: [hint] });
  const result = await (await sendTalk({ scene: { kind: 'fixed', id: '3' } })).json();
  assert.equal(result.reply.ml, reply.ml);
  assert.equal(calls.sarvam, 1);
});

test('a good turn asks the AI once', async () => {
  answerWith(goodReply);
  const response = await sendTalk();
  assert.equal(response.status, 200);
  assert.equal((await response.json()).reply.ro, 'chaaya veno?');
  assert.deepEqual(calls, { sarvam: 1, gemini: 0 });
});

test('a turn sent twice counts once', async () => {
  answerWith(goodReply);
  await Promise.all([sendTalk({ turnId: 'same' }), sendTalk({ turnId: 'same' })]);
  assert.equal(calls.sarvam, 1);
});

test('a broken answer is asked again, then goes to the backup, and never beyond two extra calls', async () => {
  answerWith('nonsense', goodReply);
  assert.equal((await sendTalk()).status, 200);
  assert.deepEqual(calls, { sarvam: 2, gemini: 0 });
  Object.assign(calls, { sarvam: 0, gemini: 0 });
  answerWith('nonsense');
  assert.equal((await sendTalk()).status, 502);
  assert.deepEqual(calls, { sarvam: 2, gemini: 1 });
});

test('when the main AI is down or slow, the backup answers', async () => {
  for (const trouble of [503, 'slow'] as const) {
    Object.assign(calls, { sarvam: 0, gemini: 0 });
    answerWith(trouble, goodReply);
    assert.equal((await sendTalk()).status, 200);
    assert.deepEqual(calls, { sarvam: 1, gemini: 1 });
  }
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
  answerWith({ ...goodReply, verdict: 'textbook', better: line('വേണ്ട', 'venda', 'No'), reply: line('ശരി', 'shari', 'Okay') }, goodReply);
  const answer = await (await sendTalk()).json();
  assert.equal(answer.verdict, 'textbook');
  assert.equal(answer.reply.ro, 'chaaya veno?');
  assert.equal(calls.sarvam, 2);
});

test('lines with letters from another script are not used', () => {
  assert.equal(readTalk({ ...goodReply, reply: line('എ几点 തുടങ്ങും?') }), null);
  const fixed = readTalk({ ...goodReply, reply: line('വേണ്ട', 'vеnda') });
  assert.ok(fixed && !fixed.isBlocked && fixed.reply.ro === 'venda');
});

test('hearing and speaking are one call each', async () => {
  answerWith();
  const heard = await send(hearRoute, new Blob(['sound']), { 'content-type': 'audio/webm;codecs=opus' });
  assert.deepEqual(await heard.json(), { text: 'വേണ്ട' });
  const spoken = await send(speakRoute, JSON.stringify({ text: 'വേണ്ട', voice: 'female' }));
  assert.equal(spoken.headers.get('content-type'), 'audio/mpeg');
  assert.equal(calls.sarvam, 2);
});

test('a typed situation asks the AI once', async () => {
  answerWith({ person: 'Rajan, your landlord', place: 'home', goal: 'Get a week', others: 'Nobody', tone: 'shop', voice: 'male', twists: ['He is late'], blocked: false });
  const answer = await makeScene('rent');
  assert.equal(answer.isBlocked, false);
  assert.equal(calls.sarvam, 1);
});

const reportRequest = {
  scene: { kind: 'fixed', id: '1' }, isGoalReached: true,
  lines: [{ isLearner: false, text: 'ചായ വേണോ?', verdict: null, better: '' }, { isLearner: true, text: 'നന്ദി', verdict: 'textbook', better: 'thanks' },
    { isLearner: true, text: 'വേണ്ട', verdict: 'natural', better: '' }, { isLearner: true, text: 'മഴ കസേര', verdict: 'unclear', better: '' }],
};
const goodReport = { summary: 'You kept it going.', went_well: [{ number: 2, text: 'Praise for a textbook line' }, { number: 3, text: 'You said venda.' }], work_on: ['Less നന്ദി'], try_next: 'Say "thanks".', meanings: [{ number: 1, en: 'Not theirs' }, { number: 2, en: 'Thank you' }, { number: 4, en: 'Made up' }, { number: 9, en: 'No such line' }] };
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
  assert.deepEqual(calls, { sarvam: 1, gemini: 1 });
  Object.assign(calls, { sarvam: 0, gemini: 0 });
  assert.equal((await sendReport({ lines: reportRequest.lines.slice(0, 1) })).status, 400);
  assert.deepEqual(calls, { sarvam: 0, gemini: 0 });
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
  assert.equal((await send(speakRoute, JSON.stringify({ text: 'x', voice: 'robot' }))).status, 400);
  assert.equal((await send(talkRoute, JSON.stringify(request), { origin: 'https://elsewhere.example' })).status, 403);
  assert.deepEqual(calls, { sarvam: 0, gemini: 0 });
});

test('failures never print a key or what the learner said', async () => {
  answerWith(503);
  const response = await sendTalk({ learnerLine: 'രഹസ്യം' });
  const everything = printed.join('\n') + (await response.text());
  assert.ok(printed.length > 0);
  assert.doesNotMatch(everything, /pretend-|രഹസ്യം/);
});
