// What the browser and the server say to each other. Both sides import these.
import type { Line, OwnScene } from './course.ts';
import type { Moment, Verdict } from './patience.ts';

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
  /** The verdict is "none" when the learner asked for help. `hardWord` is the word the reply explains then. `words` explains the reply word by word. */
  | { isBlocked: false; verdict: Verdict; isConfused: boolean; hardWord: Line | null; better: Line | null; reply: Line; words: Line[]; newWord: Line | null; suggestions: Line[]; isGoalReached: boolean };
export type SceneAnswer = { isBlocked: true } | { isBlocked: false; scene: OwnScene };
export type ReportLine = { isLearner: boolean; text: string; verdict: Moment | null; better: string };
export type ReportRequest = { reportId: string; scene: SceneChoice; isGoalReached: boolean; lines: ReportLine[] };
/** `meanings` holds the English for the learner's lines, by their place in the call. */
export type ReportAnswer = { summary: string; wentWell: string[]; workOn: string[]; tryNext: string; meanings: { index: number; en: string }[] };
export type CheckAnswer = { works: boolean; meaning: string; ro: string };
