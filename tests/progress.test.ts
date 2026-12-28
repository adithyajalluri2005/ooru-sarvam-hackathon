import assert from 'node:assert/strict';
import test from 'node:test';
import { isAssignmentOpen, isModuleDone } from '../lib/course.ts';
import { chooseLanguage } from '../lib/languageChoice.ts';
import { changeProgress, freshProgress, getProgress, progressKey, readProgress, withMissedWord, withRightAnswer } from '../lib/progress.ts';
import { courseIn } from '../lib/server/courses.ts';

const { assignments, modules, nextLesson, stages } = courseIn('ml');

const word = { ml: 'വേണ്ട', ro: 'venda', en: "I don't want it" };

test('the course has 35 modules in five stages', () => {
  assert.equal(modules.length, 35);
  assert.equal(stages.length, 5);
  assert.equal(stages.flatMap((stage) => stage.modules).length, 35);
});

test('a module is done after its six lessons, and its first three open its assignment', () => {
  const auto = assignments.find((scene) => scene.id === 'auto');
  assert.ok(auto);
  const firstHalf = ['4-0', '4-1', '4-2'];
  assert.equal(isModuleDone(firstHalf, 4), false);
  assert.equal(isModuleDone([...firstHalf, '4-3', '4-4', '4-5'], 4), true);
  assert.equal(isAssignmentOpen(auto, ['4-0', '4-1'], false), false);
  assert.equal(isAssignmentOpen(auto, firstHalf, false), true, 'open before the course doubled, so still open');
  assert.equal(isAssignmentOpen(auto, [], true), true);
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
