import { BadRequest, post, readJson, readText } from '../../../lib/server/route.ts';
import { speak } from '../../../lib/server/sarvam.ts';
import { readCourse } from '../../../lib/server/talkRequest.ts';
import { inputLimits } from '../../../lib/settings.ts';

export const maxDuration = 30;
export const POST = post(async (request) => {
  const { language: code, text, voice, isEnglish } = await readJson(request);
  const { language } = readCourse(code);
  if (voice !== 'male' && voice !== 'female') throw new BadRequest('There is no such voice.');
  const sound = await speak(language, { text: readText(text, 'The line', inputLimits.explainedCharacters), voice, isEnglish: isEnglish === true });
  return new Response(sound, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' } });
});
