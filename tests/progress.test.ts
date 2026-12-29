import assert from 'node:assert/strict';
import test from 'node:test';
import { isAssignmentOpen, isModuleDone } from '../lib/course.ts';
import { chooseLanguage } from '../lib/languageChoice.ts';
import { changeProgress, freshProgress, getProgress, progressKey, readProgress, withMissedWord, withRightAnswer, withToday, daysInARow } from '../lib/progress.ts';
import { courseIn } from '../lib/server/courses.ts';

const { assignments, modules, nextLesson, stages } = courseIn('ml');

const word = { ml: 'വേണ്ട', ro: 'venda', en: "I don't want it" };

test('the course has 35 modules in five stages', () => {
  assert.equal(modules.length, 35);
  assert.equal(stages.length, 5);
  assert.equal(stages.flatMap((stage) => stage.modules).length, 35);
});

test('a module is done after its six lessons, and its first three open its assignment', () => {
  const [auto, tea] = ['auto', 'chai'].map((id) => assignments.find((scene) => scene.id === id));
  assert.ok(auto && tea);
  const firstHalf = ['4-0', '4-1', '4-2'];
  const teaLessons = firstHalf.map((key) => key.replace('4', String(tea.opensAfterModule)));
  assert.equal(isModuleDone(firstHalf, 4), false);
  assert.equal(isModuleDone([...firstHalf, '4-3', '4-4', '4-5'], 4), true);
  assert.equal(isAssignmentOpen(tea, teaLessons.slice(0, 2), false), false);
  assert.equal(isAssignmentOpen(tea, teaLessons, false), true, 'open before the course doubled, so still open');
  assert.equal(isAssignmentOpen(tea, [], true), true);
  assert.deepEqual(assignments.filter((one) => isAssignmentOpen(one, [], false)).map((one) => one.id), [auto.id], 'a new visitor can take the auto ride');
  assert.deepEqual([nextLesson(['1-0'])?.module.id, nextLesson(['1-0'])?.part], [1, 1]);
});

test('a missed word leaves after two right answers in a row, and a miss starts the count again', () => {
  let progress = withMissedWord(freshProgress, word, 'missed');
  progress = withRightAnswer(progress, word.ml);
  assert.equal(progress.words.length, 1);
  progress = withMissedWord(progress, word, 'missed again');
  progress = withRightAnswer(progress, word.ml);
  assert.equal(progress.words.length, 1);
  assert.equal(withRightAnswer(progress, word.ml).words.length, 0);
});

test('days in a row go up once a day, and a missed day starts again', () => {
  const at = (day: number, hour = 23) => new Date(2026, 11, day, hour);
  let progress = withToday(withToday(freshProgress, at(30, 8)), at(30));
  assert.equal(daysInARow(progress, at(30)), 1);
  progress = withToday(progress, at(31, 0));
  progress = withToday(progress, new Date(2027, 0, 1));
  assert.equal(daysInARow(progress, new Date(2027, 0, 1)), 3, 'over the new year too');
  assert.equal(daysInARow(progress, new Date(2027, 0, 2)), 3, 'still there the next morning');
  assert.equal(daysInARow(progress, new Date(2027, 0, 3)), 0);
  assert.equal(daysInARow(withToday(progress, new Date(2027, 0, 3)), new Date(2027, 0, 3)), 1);
  assert.deepEqual(readProgress(JSON.stringify({ ...progress, streak: 'nonsense' })).streak, freshProgress.streak);
});

test('saved progress survives a reload, and broken parts are dropped', () => {
  const progress = { ...withMissedWord(freshProgress, word, 'missed'), doneLessons: ['2-0'], longestTalkMs: 90_000 };
  assert.deepEqual(readProgress(JSON.stringify(progress)), progress);
  assert.deepEqual(readProgress(null), freshProgress);
  assert.deepEqual(readProgress('{"doneLessons":[1,"2-0"],"words":[{"ml":3}],"longestTalkMs":"x"}'), { ...freshProgress, doneLessons: ['2-0'] });
  assert.throws(() => readProgress('{broken'));
});

test('each language keeps its own progress, and Malayalam keeps what was saved before there were others', () => {
  const box = new Map([['desilingo', JSON.stringify({ ...freshProgress, doneLessons: ['2-0'] })]]);
  globalThis.localStorage = { getItem: (key: string) => box.get(key) ?? null, setItem: (key: string, value: string) => { box.set(key, value); } } as unknown as Storage;
  assert.equal(progressKey('ml'), 'desilingo');
  assert.deepEqual(getProgress().doneLessons, ['2-0']);
  chooseLanguage('te');
  assert.deepEqual(getProgress().doneLessons, []);
  changeProgress((before) => ({ ...before, doneLessons: ['1-0'] }));
  chooseLanguage('ml');
  assert.deepEqual(getProgress().doneLessons, ['2-0']);
  chooseLanguage('te');
  assert.deepEqual(getProgress().doneLessons, ['1-0']);
  assert.deepEqual([...box.keys()].sort(), ['desilingo', 'desilingo-language', 'desilingo-te']);
});
