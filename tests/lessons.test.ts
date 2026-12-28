import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { modules } from '../lib/course.ts';
import { askedAgain, buildLesson, buildLevelCheck, isQuestion, type Exercise } from '../lib/lessons.ts';
import { fixedSounds, soundFileName } from '../lib/soundFiles.ts';

function assertFair(exercise: Exercise, where: string) {
  if (exercise.kind === 'card') return;
  if (exercise.kind === 'pairs') {
    assert.equal(exercise.lines.length, 4, `${where}: four pairs`);
    assert.equal(new Set(exercise.lines.map((line) => line.ml)).size, 4, `${where}: a line shows twice`);
    assert.equal(new Set(exercise.meanings.map((line) => line.en)).size, 4, `${where}: a meaning shows twice`);
    return;
  }
  const { options } = exercise;
  assert.ok(options.length >= 2, `${where}: too few options`);
  assert.ok(options.some((option) => option.isRight), `${where}: no right answer`);
  assert.ok(options.some((option) => !option.isRight), `${where}: nothing to get wrong`);
  assert.equal(new Set(options.map((option) => option.ml)).size, options.length, `${where}: the same option twice`);
  options.forEach((option) => assert.ok(option.ml && option.ro, `${where}: an option without both scripts`));
  if (exercise.kind === 'mean' || exercise.kind === 'pick') {
    const meanings = options.map((option) => option.en.toLowerCase());
    assert.equal(new Set(meanings).size, meanings.length, `${where}: two options mean the same`);
  }
}

test('all 210 lessons can be finished with random answers', () => {
  let played = 0;
  for (const { id } of modules) for (const part of [0, 1, 2, 3, 4, 5]) for (let round = 0; round < 3; round++) {
    const steps = buildLesson(id, part);
    let asked = 0;
    for (let index = 0; index < steps.length; index++) {
      assert.ok(++asked < 500, `module ${id} lesson ${part + 1} never ends`);
      const exercise = steps[index];
      assert.ok(exercise);
      assertFair(exercise, `module ${id} lesson ${part + 1} step ${index + 1}`);
      if (!isQuestion(exercise)) continue;
      const picked = exercise.options[Math.floor(Math.random() * exercise.options.length)];
      if (!picked?.isRight) steps.push(askedAgain(exercise));
    }
    if (round === 0) played++;
  }
  assert.equal(played, 210);
});

test('each half teaches its eight lines, then uses them in three situations and its own conversation', () => {
  for (const { id, lines, conversation, conversation2 } of modules) for (const half of [0, 1]) {
    const taught = [0, 1].flatMap((part) => buildLesson(id, half * 3 + part)).flatMap((step) => (step.kind === 'card' ? [step.line.id] : []));
    assert.deepEqual([...taught].sort(), lines.slice(half * 8, half * 8 + 8).map((line) => line.id).sort());
    const used = buildLesson(id, half * 3 + 2);
    assert.equal(used.filter((step) => step.kind === 'situation').length, 3);
    assert.equal(used.filter((step) => step.kind === 'reply').length, (half ? conversation2 : conversation).filter((turn) => turn.who === 'you').length);
  }
});

test('the level check asks six fair questions', () => {
  const steps = buildLevelCheck();
  assert.equal(steps.length, 6);
  steps.forEach((step, index) => assertFair(step, `check ${index + 1}`));
});

test('every fixed line is recorded', () => {
  const missing = fixedSounds().filter((sound) => !existsSync(`public/sound/ml/${soundFileName(sound)}`)).map((sound) => sound.ml);
  assert.deepEqual(missing, [], 'Run: npm run record');
});
