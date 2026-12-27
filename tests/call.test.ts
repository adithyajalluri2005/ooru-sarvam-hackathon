import assert from 'node:assert/strict';
import test from 'node:test';
import { CallSession, type CallSettings, type CallTools } from '../lib/callSession.ts';
import { sceneById, sceneFromOwn, type Line } from '../lib/course.ts';
import type { Heard } from '../lib/recorder.ts';
import type { TalkAnswer, TalkRequest } from '../lib/talkTypes.ts';

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
const line = (ml: string): Line => ({ ml, ro: `${ml} ro`, en: `${ml} en` });
const answer = (part: Partial<Extract<TalkAnswer, { isBlocked: false }>> = {}): TalkAnswer => ({
  isBlocked: false, verdict: 'natural', better: null, reply: line('ചായ വേണോ?'), newWord: null, suggestions: [line('ആ'), line('വേണ്ട'), line('എന്താ?')], isGoalReached: false, ...part,
});

function makeCall(options: { sceneId?: string; isHelpOn?: boolean; talk?: (request: TalkRequest) => TalkAnswer | Error; hear?: () => string | Error; speak?: () => Error | null } = {}) {
  const fixed = sceneById(options.sceneId === 'own' ? 'auto' : options.sceneId ?? 'auto');
  assert.ok(fixed);
  const scene = options.sceneId === 'own' ? sceneFromOwn(fixed) : fixed;
  const used = { talk: [] as TalkRequest[], hear: 0, speak: 0, missed: [] as Line[], endings: 0, now: 0 };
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
    play: async () => 'ended', stopPlaying() {}, releaseMic() {},
    record: () => ({ result: new Promise<Heard>((resolve) => { say = resolve; }), stop: () => say({ kind: 'stopped' }) }),
    now: () => used.now, wait: async () => {}, newId: () => `turn ${used.talk.length}`,
  };
  const settings: CallSettings = { scene, twist: '', isHelpOn: options.isHelpOn ?? false, hasMic: true, knownLines: [], missedWords: [], lastOpenings: [] };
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

test('practice shows a hint immediately, assignments wait for a tap', async () => {
  const practice = await started({ sceneId: '4', isHelpOn: true });
  assert.equal(practice.call.getState().isHintShown, true);
  const assignment = await started({ sceneId: 'auto', isHelpOn: true });
  assert.equal(assignment.call.getState().isHintShown, false);
  assignment.call.toggleHint();
  assert.equal(assignment.call.getState().isHintShown, true);
});

test('practice and Talk play the entire ride before ending once at the stop', async () => {
  for (const sceneId of ['4', 'auto']) {
    const { call, used, speakUp } = await started({
      sceneId,
      talk: (request) => answer({ isGoalReached: request.log.filter((item) => item.isLearner).length === 4 && request.learnerLine !== null }),
    });
    for (let i = 0; i < 4; i++) {
      await speakUp();
      assert.equal(call.getState().ending, null);
    }
    await speakUp();
    assert.equal(call.getState().ending?.kind, 'goal');
    assert.equal(used.talk.length, 6);
    assert.equal(used.endings, 1);
  }
});

test('a lesson can end on the learner answer without playing or logging a blank line', async () => {
  const { call, used, speakUp } = await started({ sceneId: '1', talk: (request) => request.learnerLine === null
    ? answer() : answer({ reply: { ml: '', ro: '', en: '' }, isGoalReached: true, suggestions: [] }) });
  await speakUp();
  assert.equal(call.getState().ending?.kind, 'goal');
  assert.equal(call.getState().lines.length, 2);
  assert.equal(used.speak, 1);
});

test('a custom situation still runs three minutes when the goal is reached early', async () => {
  const { call, used, speakUp } = await started({ sceneId: 'own', talk: (request) => answer({ isGoalReached: request.learnerLine !== null }) });
  await speakUp();
  await speakUp();
  assert.equal(call.getState().ending, null);
  used.now = 181_000;
  await speakUp();
  assert.equal(used.talk.at(-1)?.stage, 'last');
  assert.equal(call.getState().ending?.kind, 'goal');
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
