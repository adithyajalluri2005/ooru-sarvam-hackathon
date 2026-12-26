// Names of the recorded sound files. The recording script and the app both use this.
import { modules, type Voice } from './course.ts';
import { models, slowPace, speakers } from './settings.ts';

export type Speed = 'normal' | 'slow';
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

/** Changing the wording, the speaker or the speed changes the name, so an old recording can never play. */
export const soundFileName = ({ ml, voice }: FixedSound, speed: Speed) =>
  `${shortHash([ml, models.voice, speakers[voice], speed === 'slow' ? slowPace : 1].join('|'))}.mp3`;

/** Every fixed line the lessons can play, once each. */
export function fixedSounds(): FixedSound[] {
  const sounds = new Map<string, FixedSound>();
  const add = (ml: string, voice: Voice) => sounds.set(`${voice}|${ml}`, { ml, voice });
  for (const courseModule of modules) {
    courseModule.lines.forEach((line) => add(line.ml, 'female'));
    courseModule.lookUp.forEach((line) => add(line.ml, 'female'));
    courseModule.situations.forEach((situation) => situation.options?.forEach((option) => add(option.ml, 'female')));
    courseModule.conversation.forEach((turn) => add(turn.ml, turn.who === 'them' ? courseModule.practiceCall.voice : 'female'));
  }
  return [...sounds.values()];
}
