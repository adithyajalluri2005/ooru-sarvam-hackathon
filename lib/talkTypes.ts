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
  /** What the other person's last line means, so the help and the screen say the same. */
  lastMeaning: string;
  /** The replies the screen offers for that line, for "how do I answer?". */
  couldSay: { ml: string; en: string }[];
  /** The help so far about that line, or null when the learner isn't being helped. It's never part of `log`. */
  helpTalk: { isLearner: boolean; text: string }[] | null;
  stage: 'opening' | 'middle' | 'closing' | 'last';
  turnsLeft: number;
  level: 'easy' | 'normal' | 'quick';
  knownLines: string[];
  missedWords: string[];
  lastOpenings: string[];
};
/** `words` explains the reply word by word. `cue` says where a guided call stands, in English. */
export type ReplyAnswer = {
  isBlocked: false; help: null; verdict: Verdict; better: Line | null; reply: Line; cue?: string; words: Line[]; newWord: Line | null; suggestions: Line[]; isGoalReached: boolean;
};
/** The learner is lost. "explain" brings what to say about the line, and "go_on" means: say that same line again. */
export type HelpAnswer = { isBlocked: false; help: 'explain'; said: Line } | { isBlocked: false; help: 'go_on' };
export type TalkAnswer = { isBlocked: true } | ReplyAnswer | HelpAnswer;
/** The browser's check that an answer arrived whole. The server tests use it too, so the two can't drift apart. */
export function isTalkAnswer(answer: Partial<TalkAnswer>): boolean {
  if (answer.isBlocked !== false) return answer.isBlocked === true;
  if ('said' in answer) return answer.help === 'explain' && typeof answer.said?.ml === 'string';
  if ('reply' in answer) return typeof answer.reply?.ml === 'string';
  return 'help' in answer && answer.help === 'go_on';
}
export type SceneAnswer = { isBlocked: true } | { isBlocked: false; scene: OwnScene };
export type ReportLine = { isLearner: boolean; text: string; verdict: Moment | null; better: string };
export type ReportRequest = { reportId: string; scene: SceneChoice; isGoalReached: boolean; lines: ReportLine[] };
/** `meanings` holds the English for the learner's lines, by their place in the call. */
export type ReportAnswer = { summary: string; wentWell: string[]; workOn: string[]; tryNext: string; meanings: { index: number; en: string }[] };
export type CheckAnswer = { works: boolean; meaning: string; ro: string };
