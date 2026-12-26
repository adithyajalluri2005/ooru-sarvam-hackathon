// Checks everything the browser sends for one turn of a call.
import { allLines, sceneById } from '../course.ts';
import { verdictNames, type Moment } from '../patience.ts';
import { call, inputLimits } from '../settings.ts';
import type { ReportRequest, SceneChoice, TalkRequest } from '../talkTypes.ts';
import { BadRequest, readText, readTexts } from './route.ts';
import { readOwnScene } from './talk.ts';

const lineIds = new Set(allLines.map((line) => line.id));
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

function readChoice(value: unknown): SceneChoice {
  if (isRecord(value) && value.kind === 'fixed' && typeof value.id === 'string' && sceneById(value.id)) return { kind: 'fixed', id: value.id };
  const scene = isRecord(value) && value.kind === 'own' ? readOwnScene(value.scene) : null;
  if (!scene) throw new BadRequest('There is no such scene.');
  return { kind: 'own', scene };
}

function oneOf<const Options extends readonly string[]>(value: unknown, options: Options, name: string): Options[number] {
  const found = options.find((option) => option === value);
  if (found === undefined) throw new BadRequest(`${name} is not in the right shape.`);
  return found;
}

export function readTalkRequest(body: Record<string, unknown>): TalkRequest {
  const { turnsLeft } = body;
  if (typeof turnsLeft !== 'number' || !Number.isInteger(turnsLeft) || turnsLeft < 0 || turnsLeft > 12) throw new BadRequest('Turns left is not in the right shape.');
  const readTalkLines = (value: unknown, longest: number) => {
    if (!Array.isArray(value) || value.length > 120) throw new BadRequest('The call so far is not in the right shape.');
    return value.map((line: unknown) => {
      if (!isRecord(line) || typeof line.isLearner !== 'boolean') throw new BadRequest('The call so far is not in the right shape.');
      return { isLearner: line.isLearner, text: readText(line.text, 'A line', longest) };
    });
  };
  return {
    turnId: readText(body.turnId, 'The turn id', 60),
    scene: readChoice(body.scene),
    twist: typeof body.twist === 'string' ? body.twist.slice(0, 160) : '',
    log: readTalkLines(body.log, inputLimits.spokenCharacters),
    lastMeaning: typeof body.lastMeaning === 'string' ? body.lastMeaning.slice(0, 300) : '',
    couldSay: (Array.isArray(body.couldSay) ? body.couldSay : []).slice(0, 3).flatMap((line: unknown) => (isRecord(line) && typeof line.ml === 'string' && typeof line.en === 'string' ? [{ ml: line.ml.slice(0, 200), en: line.en.slice(0, 200) }] : [])),
    helpTalk: body.helpTalk === null || body.helpTalk === undefined ? null : readTalkLines(body.helpTalk, inputLimits.explainedCharacters),
    learnerLine: body.learnerLine === null ? null : readText(body.learnerLine, 'Your line', inputLimits.spokenCharacters),
    stage: oneOf(body.stage, ['opening', 'middle', 'closing', 'last'], 'The stage'),
    turnsLeft,
    level: oneOf(body.level, ['easy', 'normal', 'quick'], 'The level'),
    knownLines: readTexts(body.knownLines, 'Known lines', allLines.length, 10).filter((id) => lineIds.has(id)),
    missedWords: readTexts(body.missedWords, 'Missed words', 3, 260),
    lastOpenings: readTexts(body.lastOpenings, 'Last openings', 3, 260),
  };
}

export function readReportRequest(body: Record<string, unknown>): ReportRequest {
  const shape = 'The call is not in the right shape.';
  if (!Array.isArray(body.lines) || !body.lines.length || body.lines.length > call.linesInReport || typeof body.isGoalReached !== 'boolean') throw new BadRequest(shape);
  const lines = body.lines.map((line: unknown) => {
    if (!isRecord(line) || typeof line.isLearner !== 'boolean') throw new BadRequest(shape);
    const verdict = line.verdict === null ? null : oneOf(line.verdict, Object.keys(verdictNames) as Moment[], 'A verdict');
    return { isLearner: line.isLearner, verdict, text: readText(line.text, 'A line', inputLimits.spokenCharacters), better: typeof line.better === 'string' ? line.better.slice(0, 200) : '' };
  });
  if (!lines.some((line) => line.isLearner)) throw new BadRequest('There is nothing to report on.');
  return { reportId: readText(body.reportId, 'The report id', 60), scene: readChoice(body.scene), isGoalReached: body.isGoalReached, lines };
}

/** Remembers recent turns, so one that is sent twice is answered from here and counts once. */
const recent = new Map<string, Promise<unknown>>();
export function oncePerTurn<Answer>(turnId: string, work: () => Promise<Answer>): Promise<Answer> {
  const before = recent.get(turnId);
  if (before) return before as Promise<Answer>;
  const answer = work();
  recent.set(turnId, answer);
  answer.catch(() => recent.delete(turnId));
  if (recent.size > 300) recent.delete(recent.keys().next().value ?? '');
  return answer;
}
