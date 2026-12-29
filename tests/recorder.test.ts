import assert from 'node:assert/strict';
import test from 'node:test';
import { speechLevel } from '../lib/recorder.ts';

const room = Array<number>(20).fill(0.001);

test('a soft word can dip below the background threshold between syllables', () => {
  assert.ok(speechLevel([...room, 0.006, 0.007, 0.001, 0.005, 0.001]) > 0);
});

test('speech can start as soon as the mic opens', () => {
  assert.ok(speechLevel([0.008, 0.006, 0.009, 0.007, ...room]) > 0);
});

test('silence, steady fan noise and a single click do not start a turn', () => {
  assert.equal(speechLevel(Array<number>(20).fill(0)), 0);
  assert.equal(speechLevel(Array<number>(20).fill(0.022)), 0);
  assert.equal(speechLevel([...room, 0.1, ...room]), 0);
});
