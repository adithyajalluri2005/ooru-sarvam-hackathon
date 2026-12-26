import { post, readJson, readText } from '../../../lib/server/route.ts';
import { makeScene } from '../../../lib/server/talk.ts';
import { inputLimits } from '../../../lib/settings.ts';

export const maxDuration = 30;
export const POST = post(async (request) => {
  const { situation } = await readJson(request);
  return Response.json(await makeScene(readText(situation, 'The situation', inputLimits.situationCharacters)));
});
