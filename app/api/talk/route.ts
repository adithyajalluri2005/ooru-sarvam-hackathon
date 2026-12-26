import { post, readJson } from '../../../lib/server/route.ts';
import { talk } from '../../../lib/server/talk.ts';
import { oncePerTurn, readTalkRequest } from '../../../lib/server/talkRequest.ts';

export const maxDuration = 30;
export const POST = post(async (request) => {
  const turn = readTalkRequest(await readJson(request));
  return Response.json(await oncePerTurn(turn.turnId, () => talk(turn)));
});
