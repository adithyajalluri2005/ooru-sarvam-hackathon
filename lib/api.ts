// How the browser talks to our own server. Keys and outside services stay on the server.
import type { Voice } from './course.ts';
import type { LanguageCode } from './languages.ts';
import { timeouts } from './settings.ts';
import { isTalkAnswer } from './talkTypes.ts';
import type { CheckAnswer, ReportAnswer, ReportRequest, SceneAnswer, TalkAnswer, TalkRequest } from './talkTypes.ts';

/** A request that failed. The message is written for the learner. */
export class RequestFailed extends Error {}

async function send(language: LanguageCode, path: string, body: Blob | object): Promise<Response> {
  const isSound = body instanceof Blob;
  let response: Response;
  try {
    response = await fetch(`/api/${path}${isSound ? `?language=${language}` : ''}`, {
      method: 'POST',
      signal: AbortSignal.timeout(path === 'report' ? timeouts.browserReportMs : timeouts.browserMs),
      headers: { 'Content-Type': isSound ? body.type : 'application/json' },
      body: isSound ? body : JSON.stringify({ ...body, language }),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') throw new RequestFailed('That took too long.');
    throw new RequestFailed(navigator.onLine ? "I can't reach DesiLingo right now." : "You're offline.");
  }
  if (response.ok) return response;
  throw new RequestFailed(response.status === 429 ? 'Too many requests just now. Wait a minute, then try again.' : 'The line dropped for a moment.');
}

async function ask<Answer>(language: LanguageCode, path: string, body: Blob | object, isGood: (answer: Partial<Answer>) => boolean): Promise<Answer> {
  const response = await send(language, path, body);
  try {
    const answer = (await response.json()) as Partial<Answer>;
    if (isGood(answer)) return answer as Answer;
  } catch (error) {
    console.warn(`${path}: the answer was not JSON`, error);
  }
  throw new RequestFailed('The answer got lost on the way.');
}

export const askTalk = (language: LanguageCode, request: TalkRequest) => ask<TalkAnswer>(language, 'talk', request, isTalkAnswer);
export const askScene = (language: LanguageCode, situation: string) => ask<SceneAnswer>(language, 'scene', { situation }, (answer) => answer.isBlocked === true || ('scene' in answer && typeof answer.scene?.person === 'string'));
export const askCheck = (language: LanguageCode, lineId: string, heard: string) => ask<CheckAnswer>(language, 'check', { lineId, heard }, (answer) => typeof answer.works === 'boolean');
export const askReport = (language: LanguageCode, request: ReportRequest) => ask<ReportAnswer>(language, 'report', request, (answer) => typeof answer.summary === 'string' && [answer.wentWell, answer.workOn, answer.meanings].every(Array.isArray));
export const askHear = async (language: LanguageCode, sound: Blob) => (await ask<{ text: string }>(language, 'hear', sound, (answer) => typeof answer.text === 'string')).text;

/** Returns an address the player can use. A line we already made is reused. */
const made = new Map<string, Promise<string>>();
export function askSpeak(language: LanguageCode, text: string, voice: Voice, isEnglish = false): Promise<string> {
  const name = JSON.stringify([language, text, voice, isEnglish]);
  const before = made.get(name);
  if (before) return before;
  const address = send(language, 'speak', { text, voice, isEnglish }).then(async (response) => URL.createObjectURL(await response.blob()));
  made.set(name, address);
  address.catch(() => made.delete(name));
  return address;
}
