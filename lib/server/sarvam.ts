// The only file that talks to Sarvam: hearing (Saaras), speaking (Bulbul) and thinking (105B).
import type { Language, Voice } from '../course.ts';
import { models, speakers, timeouts } from '../settings.ts';
import { OutsideError, type Ask } from './outside.ts';
import type { SoundsQuestion } from './prompt.ts';

async function callSarvam(path: string, body: FormData | object, timeoutMs: number): Promise<unknown> {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new OutsideError('sarvam', 'the key is missing');
  const isForm = body instanceof FormData;
  const response = await fetch(`https://api.sarvam.ai/${path}`, {
    method: 'POST',
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'api-subscription-key': key, ...(isForm ? {} : { 'Content-Type': 'application/json' }) },
    body: isForm ? body : JSON.stringify(body),
  });
  if (!response.ok) throw new OutsideError('sarvam', `${path} answered ${response.status}`, response.status);
  return response.json();
}

/** A slow answer is given up halfway and the same thing is sent once more. */
async function sendTwice(path: string, body: FormData | object, timeoutMs: number): Promise<unknown> {
  try {
    return await callSarvam(path, body, timeoutMs / 2);
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'TimeoutError')) throw error;
    console.warn(`${path} was slow, so it is sent once more`);
    return callSarvam(path, body, timeoutMs / 2);
  }
}

type HearingMode = 'verbatim' | 'transcribe' | 'codemix';

/** One recorded line in, the words out. Nothing is saved. */
export async function hear({ sarvamCode }: Language, sound: Blob, mode: HearingMode = 'verbatim'): Promise<string> {
  const form = new FormData();
  form.set('file', sound, `line.${sound.type.split('/')[1] ?? 'webm'}`);
  form.set('model', models.hearing);
  form.set('language_code', sarvamCode);
  form.set('mode', mode);
  const result = (await sendTwice('speech-to-text', form, timeouts.hearMs)) as { transcript?: unknown };
  if (typeof result.transcript !== 'string') throw new OutsideError('sarvam', 'no transcript came back');
  return result.transcript.trim();
}

type Speech = { text: string; voice: Voice; /** An explanation is English with a few words of the language in it. */ isEnglish?: boolean; speaker?: string; model?: string };

/** Text in the language's own script in, an MP3 out. */
export async function speak({ code, sarvamCode }: Language, { text, voice, isEnglish = false, speaker, model = models.voice }: Speech): Promise<Buffer<ArrayBuffer>> {
  const result = (await sendTwice('text-to-speech', {
    text, target_language_code: isEnglish ? 'en-IN' : sarvamCode, model, speaker: speaker ?? speakers[code][voice],
    pace: 1, output_audio_codec: 'mp3',
  }, timeouts.speakMs)) as { audios?: unknown };
  const parts = Array.isArray(result.audios) ? result.audios.filter((part): part is string => typeof part === 'string' && part !== '') : [];
  if (!parts.length) throw new OutsideError('sarvam', 'no sound came back');
  return Buffer.concat(parts.map((part) => Buffer.from(part, 'base64')));
}

/** Sarvam Prism doesn't write: it says how likely each answer is. Returns how sure it is that the line sounds written, 0 to 1. */
export async function askPrism({ line, question, everyday, written }: SoundsQuestion): Promise<number> {
  const result = (await callSarvam('v2/systemone', {
    model: models.sounds, state: line, questions: { sounds: { type: 'choice', instructions: question, criteria: { everyday, written } } },
  }, timeouts.soundsMs)) as { answers?: { sounds?: { probabilities?: { written?: unknown } } } };
  const sure = result.answers?.sounds?.probabilities?.written;
  if (typeof sure !== 'number') throw new OutsideError('sarvam', 'Prism gave no answer');
  return sure;
}

/** Sarvam 105B. Returns the text of the answer, which should be JSON in the asked shape. */
export async function askSarvam({ name, system, user, shape, temperature }: Ask, timeoutMs: number): Promise<string> {
  const result = (await callSarvam('v1/chat/completions', {
    model: models.sarvamTalk, temperature,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    response_format: { type: 'json_schema', json_schema: { name, schema: shape, strict: true } },
  }, timeoutMs)) as { choices?: { message?: { content?: unknown } }[] };
  const content = result.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new OutsideError('sarvam', 'the answer was empty');
  return content;
}
