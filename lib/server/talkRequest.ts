// Checks everything the browser sends for one turn of a call.
import { allLines, sceneById } from '../course.ts';
import { inputLimits } from '../settings.ts';
import type { SceneChoice, TalkRequest } from '../talkTypes.ts';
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
  if (!Array.isArray(body.log) || body.log.length > 120) throw new BadRequest('The call so far is not in the right shape.');
  const { turnsLeft } = body;
  if (typeof turnsLeft !== 'number' || !Number.isInteger(turnsLeft) || turnsLeft < 0 || turnsLeft > 12) throw new BadRequest('Turns left is not in the right shape.');
  return {
    turnId: readText(body.turnId, 'The turn id', 60),
    scene: readChoice(body.scene),
    twist: typeof body.twist === 'string' ? body.twist.slice(0, 160) : '',
    log: body.log.map((line: unknown) => {
      if (!isRecord(line) || typeof line.isLearner !== 'boolean') throw new BadRequest('The call so far is not in the right shape.');
      return { isLearner: line.isLearner, text: readText(line.text, 'A line', inputLimits.spokenCharacters) };
    }),
    learnerLine: body.learnerLine === null ? null : readText(body.learnerLine, 'Your line', inputLimits.spokenCharacters),
    stage: oneOf(body.stage, ['opening', 'middle', 'closing', 'last'], 'The stage'),
    turnsLeft,
    level: oneOf(body.level, ['easy', 'normal', 'quick'], 'The level'),
    knownLines: readTexts(body.knownLines, 'Known lines', allLines.length, 10).filter((id) => lineIds.has(id)),
    missedWords: readTexts(body.missedWords, 'Missed words', 3, 260),
    lastOpenings: readTexts(body.lastOpenings, 'Last openings', 3, 260),
  };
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
