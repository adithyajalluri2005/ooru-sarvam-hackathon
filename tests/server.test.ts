import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { POST as hearRoute } from '../app/api/hear/route.ts';
import { POST as reportRoute } from '../app/api/report/route.ts';
import { POST as speakRoute } from '../app/api/speak/route.ts';
import { POST as talkRoute } from '../app/api/talk/route.ts';
import { sceneById, stageCalls } from '../lib/course.ts';
import { makeScene, readTalk } from '../lib/server/talk.ts';
import { isTalkAnswer } from '../lib/talkTypes.ts';

const line = (ml: string, ro = 'x', en = 'x') => ({ ml, ro, en });
const goodReply = { language: 'malayalam', book_words: '', confused: false, verdict: 'natural', better: line('', ''), reply: line('ചായ വേണോ?', 'chaaya veno?', 'Want tea?'), words: [line('ചായ', 'chaaya', 'tea'), line('', '')], new_word: line('', ''), suggestions: [line('ആ', 'aa', 'Yes')], done: false, blocked: false };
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

test('a good turn asks the AI once', async () => {
  answerWith(goodReply);
  const response = await sendTalk();
  assert.equal(response.status, 200);
  assert.equal((await response.json()).reply.ro, 'chaaya veno?');
  assert.deepEqual(calls, { sarvam: 1, gemini: 0 });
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

test('an English answer is always judged as English', () => {
  const english = readTalk({ ...goodReply, language: 'english' });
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
  Object.assign(calls, { sarvam: 0, gemini: 0 });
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
  Object.assign(calls, { sarvam: 0, gemini: 0 });
  answerWith(hard);
  assert.equal((await sendTalk({ scene })).status, 200, 'a hard line is better than no line');
  assert.deepEqual(calls, { sarvam: 2, gemini: 0 });
});

test('only the end of a stage has a call, plus the one for skipping ahead', () => {
  const open = Array.from({ length: 35 }, (_, index) => index + 1).filter((id) => sceneById(String(id)));
  assert.deepEqual(open, [1, ...stageCalls.keys()]);
  assert.deepEqual([...stageCalls.keys()], [6, 13, 20, 29, 35]);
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
