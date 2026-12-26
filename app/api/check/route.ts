import { allLines } from '../../../lib/course.ts';
import { BadRequest, post, readJson, readText } from '../../../lib/server/route.ts';
import { checkLine } from '../../../lib/server/talk.ts';
import { inputLimits } from '../../../lib/settings.ts';

export const maxDuration = 30;
export const POST = post(async (request) => {
  const { lineId, heard } = await readJson(request);
  if (!allLines.some((line) => line.id === lineId)) throw new BadRequest('There is no such line.');
  return Response.json(await checkLine(String(lineId), readText(heard, 'What was heard', inputLimits.spokenCharacters)));
});
