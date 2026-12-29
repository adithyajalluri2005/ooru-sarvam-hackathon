// The report after a call: what went well, what to practise, and what each of the learner's lines meant.
import type { Course } from '../course.ts';
import { verdictNames } from '../patience.ts';
import { timeouts } from '../settings.ts';
import type { ReportAnswer, ReportLine, ReportRequest } from '../talkTypes.ts';
import { think } from './gemini.ts';
import { reportPrompt } from './prompt.ts';

const text = { type: 'string' };
const texts = { type: 'array', items: text };
const reportShape = {
  type: 'object',
  properties: {
    summary: text, went_well: { type: 'array', items: { type: 'object', properties: { number: { type: 'integer' }, text }, required: ['number', 'text'] } }, work_on: texts, try_next: text,
    meanings: { type: 'array', items: { type: 'object', properties: { number: { type: 'integer' }, en: text }, required: ['number', 'en'] } },
  },
  required: ['summary', 'went_well', 'work_on', 'try_next', 'meanings'],
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
/** Asking for help is always fine, so no tip may put anyone off it. The AI also sometimes lists a verdict, such as "too_long", where a tip should be. */
const isAboutAskingForHelp = (tip: string) => /\bask(ing|ed)?\b.*\b(help|repeat|explain|meaning|means)\b/i.test(tip);
const isTip = (tip: string) => !isAboutAskingForHelp(tip) && !Object.keys(verdictNames).some((verdict) => verdict === tip.toLowerCase().replace(/\W+/g, '_'));

export function readReport({ toLatin }: Course, value: unknown, lines: ReportLine[]): ReportAnswer | null {
  /** The report is in English letters. Most learners can't read the script, so any that slips in is spelled out. */
  const sentence = (from: unknown, longest = 300) => (typeof from === 'string' ? toLatin(from.replace(/[<>{}]/g, '').replace(/\s+/g, ' ').trim()).slice(0, longest) : '');
  const sentences = (from: unknown, most: number) => (Array.isArray(from) ? from.map((item) => sentence(item)).filter(Boolean).slice(0, most) : []);
  if (!isRecord(value)) return null;
  const summary = sentence(value.summary, 500);
  const wasJudged = lines.some((line) => line.isLearner && line.verdict);
  if (!summary) return null;
  const meanings = (Array.isArray(value.meanings) ? value.meanings : []).flatMap((item: unknown) => {
    if (!isRecord(item) || typeof item.number !== 'number') return [];
    const [index, en] = [item.number - 1, sentence(item.en)];
    const line = lines[index];
    return line?.isLearner && line.verdict !== 'unclear' && en ? [{ index, en }] : [];
  });
  // Praise only counts when it points at a line that really was natural.
  const praise = (Array.isArray(value.went_well) ? value.went_well : []).flatMap((item: unknown) => {
    const line = isRecord(item) && typeof item.number === 'number' ? lines[item.number - 1] : undefined;
    return isRecord(item) && line?.isLearner && line.verdict === 'natural' ? [sentence(item.text)] : [];
  });
  return { summary, wentWell: sentences(praise, 3), workOn: wasJudged ? sentences(value.work_on, 6).filter(isTip).slice(0, 2) : [], tryNext: [sentence(value.try_next)].find(isTip) ?? '', meanings };
}

export async function writeReport(course: Course, { scene: choice, isGoalReached, lines }: ReportRequest): Promise<ReportAnswer> {
  const scene = choice.kind === 'fixed' ? course.sceneById(choice.id) : choice.scene;
  if (!scene) throw new Error('There is no such scene');
  return think(
    { name: 'report', ...reportPrompt(course, scene, isGoalReached, lines), shape: reportShape, temperature: 0.3, timeoutMs: timeouts.reportMs },
    (value) => readReport(course, value, lines),
    { extraCalls: 1, endsAt: Date.now() + 25_000 },
  );
}
