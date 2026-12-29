// Names of the recorded sound files. The recording script and the app both use this.
import type { Course, Voice } from './course.ts';
import type { LanguageCode } from './languages.ts';
import { models, speakers } from './settings.ts';

export type FixedSound = { ml: string; voice: Voice };

/** A short, stable name for a text. Not for security. */
function shortHash(text: string) {
  let first = 0xdeadbeef;
  let second = 0x41c6ce57;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    first = Math.imul(first ^ code, 2654435761);
    second = Math.imul(second ^ code, 1597334677);
  }
  first = Math.imul(first ^ (first >>> 16), 2246822507) ^ Math.imul(second ^ (second >>> 13), 3266489909);
  second = Math.imul(second ^ (second >>> 16), 2246822507) ^ Math.imul(first ^ (first >>> 13), 3266489909);
  return (4294967296 * (2097151 & second) + (first >>> 0)).toString(36);
}

/** Changing the wording or the speaker changes the name, so an old recording can never play. */
const soundFileName = (code: LanguageCode, { ml, voice }: FixedSound) => `${shortHash([ml, models.voice, speakers[code][voice], 1].join('|'))}.mp3`;
/** Its place in the public folder. Each language has its own. */
export const soundPath = (code: LanguageCode, sound: FixedSound) => `/sound/${code}/${soundFileName(code, sound)}`;

/** Every fixed line the lessons can play, once each. */
export function fixedSounds({ modules }: Course): FixedSound[] {
  const sounds = new Map<string, FixedSound>();
  const add = (ml: string, voice: Voice) => sounds.set(`${voice}|${ml}`, { ml, voice });
  for (const courseModule of modules) {
    courseModule.lines.forEach((line) => add(line.ml, 'female'));
    courseModule.lookUp.forEach((line) => add(line.ml, 'female'));
    courseModule.situations.forEach((situation) => situation.options?.forEach((option) => add(option.ml, 'female')));
    [...courseModule.conversation, ...courseModule.conversation2].forEach((turn) => add(turn.ml, turn.who === 'them' ? courseModule.practiceCall.voice : 'female'));
  }
  return [...sounds.values()];
}
