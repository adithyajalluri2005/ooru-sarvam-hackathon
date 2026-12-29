import { post, readJson } from '../../../lib/server/route.ts';
import { talk } from '../../../lib/server/talk.ts';
import { oncePerTurn, readCourse, readTalkRequest } from '../../../lib/server/talkRequest.ts';

export const maxDuration = 30;
export const POST = post(async (request) => {
  const body = await readJson(request);
  const course = readCourse(body.language);
  const turn = readTalkRequest(course, body);
  return Response.json(await oncePerTurn(turn.turnId, () => talk(course, turn)));
});
