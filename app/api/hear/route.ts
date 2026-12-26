import { BadRequest, post, readBytes } from '../../../lib/server/route.ts';
import { hear } from '../../../lib/server/sarvam.ts';
import { inputLimits } from '../../../lib/settings.ts';

export const maxDuration = 30;
const soundTypes = ['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/wav'];

export const POST = post(async (request) => {
  // Browsers add ";codecs=opus", which Sarvam refuses.
  const type = request.headers.get('content-type')?.split(';')[0]?.trim() ?? '';
  if (!soundTypes.includes(type)) throw new BadRequest('That is not a sound we can use.', 415);
  const sound = await readBytes(request, inputLimits.soundBytes);
  const heard = await hear(new Blob([sound], { type }));
  return Response.json({ text: heard.slice(0, inputLimits.spokenCharacters) });
});
