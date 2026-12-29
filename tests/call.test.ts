import assert from 'node:assert/strict';
import test from 'node:test';
import { CallSession, type CallSettings, type CallTools } from '../lib/callSession.ts';
import { sceneFromOwn, type Line } from '../lib/course.ts';
import type { Heard } from '../lib/recorder.ts';
import { courseIn } from '../lib/server/courses.ts';
import type { ReplyAnswer, TalkAnswer, TalkRequest } from '../lib/talkTypes.ts';

const course = courseIn('ml');
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const line = (ml: string): Line => ({ ml, ro: `${ml} ro`, en: `${ml} en` });
const answer = (part: Partial<ReplyAnswer> = {}): TalkAnswer => ({
  isBlocked: false, help: null, verdict: 'natural', better: null, reply: line('ചായ വേണോ?'), words: [], newWord: null, suggestions: [line('ആ'), line('വേണ്ട'), line('എന്താ?')], isGoalReached: false, ...part,
});

function makeCall(options: { sceneId?: string; isHelpOn?: boolean; talk?: (request: TalkRequest) => TalkAnswer | Error; hear?: () => string | Error; speak?: () => Error | null; play?: (text: string) => Promise<void> | null } = {}) {
  const fixed = course.sceneById(options.sceneId === 'own' ? 'auto' : options.sceneId ?? 'auto');
  assert.ok(fixed);
  const scene = options.sceneId === 'own' ? sceneFromOwn(fixed) : fixed;
  const used = { talk: [] as TalkRequest[], hear: 0, speak: 0, missed: [] as Line[], speeds: [] as number[], endings: 0, now: 0 };
  let say: (heard: Heard) => void = () => {};
  const made = new Set<string>();
  const tools: CallTools = {
    async talk(request) {
      used.talk.push(request);
      const result = (options.talk ?? (() => answer()))(request);
      if (result instanceof Error) throw result;
      return result;
    },
    async hear() {
      used.hear++;
      const result = (options.hear ?? (() => 'വേണ്ട'))();
      if (result instanceof Error) throw result;
      return result;
    },
    async speak(text) {
      const problem = options.speak?.();
      if (problem) throw problem;
      if (!made.has(text)) used.speak++;
      made.add(text);
      return text;
    },
    play: async (address, speed = 1) => { used.speeds.push(speed); await options.play?.(address); return 'ended'; }, stopPlaying() {}, releaseMic() {},
    record: () => ({ result: new Promise<Heard>((resolve) => { say = resolve; }), stop: () => say({ kind: 'stopped' }), done: () => say({ kind: 'sound', sound: new Blob(['x']) }) }),
    now: () => used.now, wait: async () => {}, newId: () => `turn ${used.talk.length}`,
  };
  const settings: CallSettings = { course, scene, twist: '', isHelpOn: options.isHelpOn ?? false, hasMic: true, knownLines: [], missedWords: [], lastOpenings: [] };
  const call = new CallSession(settings, tools, { onMissed: (better) => used.missed.push(better), onOpening() {}, onEnd: () => { used.endings++; } });
  const speakUp = async (heard: Heard = { kind: 'sound', sound: new Blob(['x']) }) => {
    say(heard);
    await settle();
  };
  return { call, used, speakUp };
}
// start() only resolves when the call stops listening, so the tests don't wait for it.
async function started(options: Parameters<typeof makeCall>[0] = {}) {
  const made = makeCall(options);
  void made.call.start();
  await settle();
  return made;
}

test('"Done talking" sends what was said, and does nothing while the other person talks', async () => {
  const { call, used } = await started();
  call.doneTalking();
  call.doneTalking();
  await settle();
  assert.equal(used.hear, 1);
  assert.equal(used.talk.length, 2);
  assert.equal(call.getState().lines.filter((line) => line.isLearner).length, 1);
});

test('the opening costs one talk and one voice, and a turn costs one of each', async () => {
  const { call, used, speakUp } = await started();
  assert.deepEqual([used.talk.length, used.speak, used.hear], [1, 1, 0]);
  assert.equal(call.getState().phase, 'listening');
  await speakUp();
  assert.deepEqual([used.talk.length, used.hear], [2, 1]);
  assert.equal(call.getState().phase, 'listening');
});

test('say again and a double tap cost nothing extra', async () => {
  const { call, used } = await started();
  call.sayAgain();
  call.sayAgain();
  await settle();
  assert.deepEqual([used.talk.length, used.speak, used.hear], [1, 1, 0]);
  call.tapLine(line('ആ'));
  call.tapLine(line('ആ'));
  await settle();
  assert.equal(used.talk.length, 2);
});

test('patience follows the verdicts, stops at 100, and silence costs 15 without any call', async () => {
  const verdicts = ['none', 'natural', 'textbook', 'too_long'] as const;
  let index = 0;
  const { call, used, speakUp } = await started({ talk: () => answer({ verdict: verdicts[index++] ?? 'natural', better: line('ശരി') }) });
  await speakUp();
  assert.equal(call.getState().patience, 100);
  await speakUp();
  assert.equal(call.getState().patience, 75);
  await speakUp();
  assert.equal(call.getState().patience, 65);
  const before = used.talk.length;
  await speakUp({ kind: 'silence' });
  assert.equal(call.getState().patience, 50);
  assert.equal(used.talk.length, before);
});

test('a good line at the wrong moment moves nothing', async () => {
  const verdicts = ['none', 'english', 'off_topic', 'off_topic'] as const;
  let index = 0;
  const { call, used, speakUp } = await started({ talk: () => answer({ verdict: verdicts[index++] ?? 'natural', better: null }) });
  await speakUp();
  await speakUp();
  await speakUp();
  assert.equal(call.getState().patience, 60);
  assert.equal(used.missed.length, 0);
});

test('at zero they switch to English and the call ends once', async () => {
  const { call, used, speakUp } = await started({ talk: (request) => answer({ verdict: request.learnerLine ? 'english' : 'none' }) });
  await speakUp();
  await speakUp();
  await speakUp();
  const { ending, lines, phase } = call.getState();
  assert.equal(ending?.kind, 'patience');
  assert.equal(phase, 'over');
  assert.match(lines.at(-1)?.line.ml ?? '', /sir/);
  assert.equal(used.endings, 1);
});

test('our failure never costs patience, and trying again sends the same turn', async () => {
  let isDown = false;
  const { call, used, speakUp } = await started({ talk: () => (isDown ? new Error("You're offline.") : answer()) });
  isDown = true;
  await speakUp();
  assert.equal(call.getState().phase, 'problem');
  assert.equal(call.getState().patience, 100);
  isDown = false;
  call.retry();
  call.retry();
  await settle();
  assert.equal(call.getState().phase, 'listening');
  assert.equal(used.talk.length, 3);
  assert.equal(used.talk[1]?.turnId, used.talk[2]?.turnId);
  assert.equal(call.getState().lines.filter((one) => one.isLearner).length, 1);
});

test('a failed hearing keeps the recording, and a noise with no words costs nothing', async () => {
  const results: (string | Error)[] = [new Error('The line dropped for a moment.'), '', 'വേണ്ട'];
  const { call, used, speakUp } = await started({ hear: () => results.shift() ?? 'വേണ്ട' });
  await speakUp();
  assert.equal(call.getState().phase, 'problem');
  call.retry();
  await settle();
  assert.equal(call.getState().phase, 'listening');
  assert.equal(call.getState().patience, 100);
  await speakUp();
  assert.equal(used.hear, 3);
  assert.equal(used.talk.length, 2);
});

test('when the voice fails the line is shown and the call goes on', async () => {
  const { call } = await started({ speak: () => new Error('down') });
  assert.equal(call.getState().phase, 'listening');
  assert.equal(call.getState().isTextShown, true);
  assert.match(call.getState().notice, /voice/);
});

test('a blocked mic leaves lines to tap', async () => {
  const { call, used, speakUp } = await started();
  await speakUp({ kind: 'blocked' });
  assert.equal(call.getState().hasMic, false);
  call.tapLine(line('ആ'));
  await settle();
  assert.equal(used.talk.length, 2);
  assert.equal(call.getState().phase, 'listening');
});

test('a hint waits for a tap, and where the ride stands is kept with the line', async () => {
  const { call } = await started({ isHelpOn: true, talk: () => answer({ cue: 'You need a ride.' }) });
  assert.equal(call.getState().isHintShown, false);
  assert.equal(call.getState().lines[0]?.cue, 'You need a ride.');
  call.toggleHint();
  assert.equal(call.getState().isHintShown, true);
});

test('a guided call plays the entire ride before ending once at the stop', async () => {
  const { call, used, speakUp } = await started({ talk: (request) => answer({ isGoalReached: request.log.filter((item) => item.isLearner).length === 4 && request.learnerLine !== null }) });
  for (let i = 0; i < 4; i++) {
    await speakUp();
    assert.equal(call.getState().ending, null);
  }
  await speakUp();
  assert.equal(call.getState().ending?.kind, 'goal');
  assert.equal(used.talk.length, 6);
  assert.equal(used.endings, 1);
});

test('a guided call can end on the learner answer without playing or logging a blank line', async () => {
  const { call, used, speakUp } = await started({ talk: (request) => request.learnerLine === null
    ? answer() : answer({ reply: { ml: '', ro: '', en: '' }, isGoalReached: true, suggestions: [] }) });
  await speakUp();
  assert.equal(call.getState().ending?.kind, 'goal');
  assert.equal(call.getState().lines.length, 2);
  assert.equal(used.speak, 1);
});

test('an open call still runs three minutes when the goal is reached early', async () => {
  for (const sceneId of ['own', '6']) {
    const { call, used, speakUp } = await started({ sceneId, talk: (request) => answer({ isGoalReached: request.learnerLine !== null }) });
    await speakUp();
    await speakUp();
    assert.equal(call.getState().ending, null);
    used.now = 181_000;
    await speakUp();
    assert.equal(used.talk.at(-1)?.stage, 'last');
    assert.equal(call.getState().ending?.kind, 'goal');
  }
});

test('without the goal there are two more turns after three minutes', async () => {
  const { call, used, speakUp } = await started();
  await speakUp();
  used.now = 181_000;
  await speakUp();
  await speakUp();
  assert.equal(call.getState().ending, null);
  await speakUp();
  assert.deepEqual(used.talk.slice(-3).map((request) => request.stage), ['closing', 'closing', 'last']);
  assert.equal(call.getState().ending?.kind, 'time');
});

const explained: TalkAnswer = { isBlocked: false, help: 'explain', said: line('It means "Want tea?" ചായ is tea. പോവാം?') };

test('when the learner is lost the talk waits: explain, more questions, then the very same line again', async () => {
  const heard = ['What does that mean?', 'ചായ എന്താ?', 'ശരി.', 'വേണ്ട'];
  const { call, used, speakUp } = await started({ hear: () => heard.shift() ?? '', talk: (request) => (['What does that mean?', 'ചായ എന്താ?'].includes(request.learnerLine ?? '') ? explained : answer(request.learnerLine ? { reply: line('പാല് വേണോ?') } : { verdict: 'none' })) });
  await speakUp();
  assert.equal(call.getState().helpWith?.line.ml, 'ചായ വേണോ?');
  assert.equal(call.getState().phase, 'listening');
  await speakUp();
  assert.deepEqual(used.talk[2]?.log, [{ isLearner: false, text: 'ചായ വേണോ?' }], 'the help never enters the talk');
  assert.deepEqual(used.talk[2]?.helpTalk?.length, 2);
  const before = { talk: used.talk.length, speak: used.speak };
  await speakUp();
  assert.deepEqual({ talk: used.talk.length, speak: used.speak }, before, 'going on asks nobody and reuses the sound');
  assert.equal(call.getState().helpWith, null);
  assert.equal(call.getState().lines.at(-1)?.line.ml, 'ചായ വേണോ?');
  await speakUp();
  assert.deepEqual(used.talk.at(-1)?.log, [{ isLearner: false, text: 'ചായ വേണോ?' }]);
  assert.equal(used.talk.at(-1)?.helpTalk, null);
  assert.equal(call.getState().lines.at(-1)?.line.ml, 'പാല് വേണോ?');
});

test('help costs no patience, no time, and is never a mistake, even with help off', async () => {
  const { call, used, speakUp } = await started({ talk: (request) => (request.learnerLine === 'മനസ്സിലായില്ല' ? explained : answer()) });
  call.askForHelp();
  call.askForHelp();
  await settle();
  assert.equal(used.talk.length, 2);
  await speakUp({ kind: 'silence' });
  await speakUp({ kind: 'silence' });
  assert.ok(call.getState().helpWith, 'reading takes time');
  used.now = 200_000;
  await speakUp({ kind: 'silence' });
  assert.equal(call.getState().helpWith, null);
  assert.equal(call.getState().lines.at(-1)?.line.ml, 'ചായ വേണോ?', 'the line comes back by itself');
  assert.equal(call.getState().patience, 100);
  assert.equal(call.getState().lines.find((one) => one.isLearner)?.verdict, undefined);
  assert.equal(used.missed.length, 0);
  await speakUp();
  assert.equal(used.talk.at(-1)?.stage, 'middle', 'time spent on help is not talking time');
});

test('a long explanation can be cut short', async () => {
  let finish: () => void = () => {};
  const { call } = await started({ talk: (request) => (request.learnerLine ? explained : answer()), play: (text) => (text.startsWith('It means') ? new Promise<void>((resolve) => { finish = resolve; }) : null) });
  call.askForHelp();
  await settle();
  assert.equal(call.getState().phase, 'talking');
  call.goOn();
  call.goOn();
  await settle();
  assert.equal(call.getState().phase, 'listening');
  assert.equal(call.getState().lines.at(-1)?.line.ml, 'ചായ വേണോ?');
  finish();
  await settle();
  assert.equal(call.getState().lines.length, 4, 'the old explanation changes nothing when it ends');
});

test('answering the line in the middle of the help carries on with the talk', async () => {
  const { call, speakUp } = await started({ hear: () => 'വേണ്ട', talk: (request) => (request.learnerLine === 'മനസ്സിലായില്ല' ? explained : answer(request.learnerLine ? { reply: line('പാല് വേണോ?') } : {})) });
  call.askForHelp();
  await settle();
  await speakUp();
  assert.equal(call.getState().helpWith, null);
  assert.equal(call.getState().lines.at(-1)?.line.ml, 'പാല് വേണോ?');
});

test('slower plays the sound we already have, and reading the help costs no patience', async () => {
  const { call, used, speakUp } = await started();
  call.toggleHint();
  call.saySlower();
  await settle();
  assert.deepEqual([used.talk.length, used.speak, used.hear], [1, 1, 0]);
  assert.ok((used.speeds.at(-1) ?? 1) < 1);
  await speakUp({ kind: 'silence' });
  assert.equal(call.getState().patience, 100);
  assert.equal(call.getState().isHintShown, true);
});

test('with help on, silence shows hints and then rests the mic', async () => {
  const { call, used, speakUp } = await started({ isHelpOn: true });
  await speakUp({ kind: 'silence' });
  await speakUp({ kind: 'silence' });
  assert.equal(call.getState().isHintShown, true);
  await speakUp({ kind: 'silence' });
  assert.equal(call.getState().isMuted, true);
  assert.equal(call.getState().patience, 100);
  assert.equal(used.talk.length, 1);
});

test('hanging up before saying anything has no result', async () => {
  const { call } = await started();
  assert.equal(call.hangUp(), false);
  const other = await started();
  await other.speakUp();
  assert.equal(other.call.hangUp(), true);
  assert.equal(other.call.getState().ending?.kind, 'ended');
});
