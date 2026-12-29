import { isLineId } from '../../../lib/course.ts';
import { BadRequest, post, readJson, readText } from '../../../lib/server/route.ts';
import { checkLine } from '../../../lib/server/talk.ts';
import { readCourse } from '../../../lib/server/talkRequest.ts';
import { inputLimits } from '../../../lib/settings.ts';

export const maxDuration = 30;
export const POST = post(async (request) => {
  const { language, lineId, heard } = await readJson(request);
  const course = readCourse(language);
  if (typeof lineId !== 'string' || !isLineId(lineId)) throw new BadRequest('There is no such line.');
  return Response.json(await checkLine(course, lineId, readText(heard, 'What was heard', inputLimits.spokenCharacters)));
});
