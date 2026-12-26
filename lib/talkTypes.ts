// What the browser and the server say to each other. Both sides import these.
import type { Line, OwnScene } from './course.ts';
import type { Verdict } from './patience.ts';

export type SceneChoice = { kind: 'fixed'; id: string } | { kind: 'own'; scene: OwnScene };
export type TalkRequest = {
  /** One id per turn, so a turn that is sent twice counts once. */
  turnId: string;
  scene: SceneChoice;
  twist: string;
  log: { isLearner: boolean; text: string }[];
  learnerLine: string | null;
  stage: 'opening' | 'middle' | 'closing' | 'last';
  turnsLeft: number;
  level: 'easy' | 'normal' | 'quick';
  knownLines: string[];
  missedWords: string[];
  lastOpenings: string[];
};
export type TalkAnswer =
  | { isBlocked: true }
  | { isBlocked: false; verdict: Verdict; better: Line | null; reply: Line; newWord: Line | null; suggestions: Line[]; isGoalReached: boolean };
export type SceneAnswer = { isBlocked: true } | { isBlocked: false; scene: OwnScene };
export type CheckAnswer = { works: boolean; meaning: string; ro: string };
