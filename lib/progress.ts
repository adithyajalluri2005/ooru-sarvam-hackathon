// Saved progress. Lives in this browser only.
import { useSyncExternalStore } from 'react';
import { allLines, type Line } from './course.ts';

export type SavedWord = Line & { why: string; rightInARow: number };
export type Progress = {
  doneLines: string[];
  doneLessons: string[];
  /** Modules whose practice call reached its goal. */
  doneCalls: number[];
  words: SavedWord[];
  openings: string[];
  corrections: Record<string, string>;
  longestTalkMs: number;
  goalsReached: number;
  isEverythingOpen: boolean;
  startModule: number;
  hasAgreedToMic: boolean;
};

const storageKey = 'desilingo';
const rightAnswersToLeave = 2;
const lineIds = new Set(allLines.map((line) => line.id));

export const freshProgress: Progress = {
  doneLines: [], doneLessons: [], doneCalls: [], words: [], openings: [], corrections: {},
  longestTalkMs: 0, goalsReached: 0, isEverythingOpen: false, startModule: 1, hasAgreedToMic: false,
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const texts = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);
const count = (value: unknown, otherwise = 0) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : otherwise);
const isWord = (value: unknown): value is SavedWord => isRecord(value) && ['ml', 'ro', 'en', 'why'].every((key) => typeof value[key] === 'string');

/** Turns whatever was in storage into progress we can trust. */
export function readProgress(saved: string | null): Progress {
  if (saved === null) return freshProgress;
  const data: unknown = JSON.parse(saved);
  if (!isRecord(data)) throw new Error('Saved progress has the wrong shape');
  const corrections = isRecord(data.corrections) ? Object.entries(data.corrections) : [];
  return {
    doneLines: texts(data.doneLines).filter((id) => lineIds.has(id)),
    doneLessons: texts(data.doneLessons),
    doneCalls: Array.isArray(data.doneCalls) ? data.doneCalls.filter((id): id is number => typeof id === 'number') : [],
    words: Array.isArray(data.words) ? data.words.filter(isWord).map((word) => ({ ...word, rightInARow: count(word.rightInARow) })) : [],
    openings: texts(data.openings).slice(0, 3),
    corrections: Object.fromEntries(corrections.filter((entry): entry is [string, string] => typeof entry[1] === 'string' && lineIds.has(entry[0]))),
    longestTalkMs: count(data.longestTalkMs),
    goalsReached: count(data.goalsReached),
    isEverythingOpen: data.isEverythingOpen === true,
    startModule: count(data.startModule, 1) || 1,
    hasAgreedToMic: data.hasAgreedToMic === true,
  };
}

export const withItem = <T>(list: readonly T[], item: T) => (list.includes(item) ? [...list] : [...list, item]);

export function withMissedWord(progress: Progress, line: Line, why: string): Progress {
  if (!line.ml || !line.ro) return progress;
  const others = progress.words.filter((word) => word.ml !== line.ml);
  return { ...progress, words: [{ ml: line.ml, ro: line.ro, en: line.en, why, rightInARow: 0 }, ...others] };
}

/** A saved word leaves after two right answers in a row. */
export function withRightAnswer(progress: Progress, ml: string): Progress {
  const words = progress.words
    .map((word) => (word.ml === ml ? { ...word, rightInARow: word.rightInARow + 1 } : word))
    .filter((word) => word.rightInARow < rightAnswersToLeave);
  return { ...progress, words };
}

type Store = { progress: Progress; isReady: boolean; problem: string };
const serverStore: Store = { progress: freshProgress, isReady: false, problem: '' };
let store: Store | null = null;
const listeners = new Set<() => void>();

function load(): Store {
  try {
    return { progress: readProgress(localStorage.getItem(storageKey)), isReady: true, problem: '' };
  } catch (error) {
    console.warn('Could not read saved progress', error);
    return { progress: freshProgress, isReady: true, problem: "Your saved progress couldn't be read, so you're starting fresh." };
  }
}

const current = () => (store ??= load());

export const getProgress = () => current().progress;

export function changeProgress(change: (progress: Progress) => Progress) {
  const progress = change(current().progress);
  let problem = '';
  try {
    localStorage.setItem(storageKey, JSON.stringify(progress));
  } catch (error) {
    console.warn('Could not save progress', error);
    problem = "This browser isn't letting DesiLingo save, so your progress goes when you close the page.";
  }
  store = { progress, isReady: true, problem };
  listeners.forEach((tell) => tell());
}

function subscribe(tell: () => void) {
  const onOtherTab = (event: StorageEvent) => {
    if (event.key !== storageKey) return;
    store = load();
    tell();
  };
  listeners.add(tell);
  window.addEventListener('storage', onOtherTab);
  return () => {
    listeners.delete(tell);
    window.removeEventListener('storage', onOtherTab);
  };
}

export const useProgress = () => useSyncExternalStore(subscribe, current, () => serverStore);
