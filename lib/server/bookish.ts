// Does the learner's line sound like a book? The conversation AI rarely notices, so Sarvam Prism is asked at the same time.
import type { Course, Line } from '../course.ts';
import { hearingBook } from '../settings.ts';
import type { ReplyAnswer, TalkAnswer, TalkRequest } from '../talkTypes.ts';
import { isNearlySame } from './answers.ts';
import { soundsPrompt } from './prompt.ts';
import { askPrism } from './sarvam.ts';

/** How sure Prism is, 0 to 1. Null when it's slow or down: our failure is never the learner's mistake. */
export async function soundsLikeABook(course: Course, learnerLine: string | null): Promise<number | null> {
  if (learnerLine === null || !course.hasScript(learnerLine)) return null;
  try {
    return await askPrism(soundsPrompt(course, learnerLine));
  } catch (error) {
    console.warn(`prism: ${error instanceof Error ? error.message : 'failed'}`);
    return null;
  }
}

/** The AI once offered its own reply as a better way to say the learner's line. */
function isTheirOwnLine(better: Line, reply: Line, request: TalkRequest) {
  const last = request.log.findLast((line) => !line.isLearner)?.text ?? '';
  const parts = [reply.ml, last].flatMap((line) => [line, ...line.split(/[.?!,।]+/)]);
  return parts.some((part) => isNearlySame(part, better.ml));
}

/** Settles the verdict, and keeps only a correction that is worth showing. */
export function settled(answer: ReplyAnswer, request: TalkRequest, bookish: number | null): TalkAnswer {
  const isNew = answer.better !== null && !isNearlySame(answer.better.ml, request.learnerLine ?? '');
  const better = isNew && answer.better && !isTheirOwnLine(answer.better, answer.reply, request) ? answer.better : null;
  let { verdict } = answer;
  // Two opinions are needed: Prism hears a book, and the other AI has a more everyday way to say it.
  if (verdict === 'natural' && isNew && bookish !== null && bookish > hearingBook.leastSure) verdict = 'textbook';
  // With nothing better to show, "sounds like a textbook" only costs patience and teaches nothing.
  else if (verdict === 'textbook' && (!better || (bookish !== null && bookish < hearingBook.notABook))) verdict = 'natural';
  const isFine = verdict === 'natural' || verdict === 'none' || verdict === 'off_topic';
  return { ...answer, verdict, better: isFine ? null : better };
}
