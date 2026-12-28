import { compareCases, compareRequest, compareThinkers, type CompareThinker } from '../../../lib/compareCases.ts';
import { readTalk, talkShape } from '../../../lib/server/answers.ts';
import { courseIn } from '../../../lib/server/courses.ts';
import { askGemini } from '../../../lib/server/gemini.ts';
import { BadRequest, isOwnLaptop, post, readJson } from '../../../lib/server/route.ts';
import { askSarvam } from '../../../lib/server/sarvam.ts';
import { questionFor } from '../../../lib/server/talk.ts';
import { models } from '../../../lib/settings.ts';

const timeoutMs = 20_000;
/** The ten moments are in Malayalam. */
const course = courseIn('ml');

/** One try, one AI, no backup and no repair, so the comparison is fair. */
export const POST = post(async (request) => {
  if (!isOwnLaptop(request.headers.get('host'))) throw new BadRequest('Not here.', 404);
  const { index, thinker } = await readJson(request);
  const one = compareCases[Number(index)];
  if (!one || typeof thinker !== 'string' || !Object.hasOwn(compareThinkers, thinker)) throw new BadRequest('There is no such case.');
  const ask = { name: 'talk', ...questionFor(course, compareRequest(one)), shape: talkShape(course), temperature: 0.6 };
  const startedAt = Date.now();
  const which = thinker as CompareThinker;
  const text = which === 'sarvam' ? await askSarvam(ask, timeoutMs) : await askGemini(ask, timeoutMs, models[which]);
  return Response.json({ tookMs: Date.now() - startedAt, answer: readTalk(course, JSON.parse(text)) });
});
