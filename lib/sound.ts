// The one place that plays sound. One player, so two lines never talk over each other.
import type { Voice } from './course.ts';
import type { LanguageCode } from './languages.ts';
import { soundPath } from './soundFiles.ts';

export type HowItEnded = 'ended' | 'stopped' | 'failed';
const silentSound = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
let player: HTMLAudioElement | null = null;
let finish: ((how: HowItEnded) => void) | null = null;

export function stopSound() {
  finish?.('stopped');
  player?.pause();
}

/** Phones keep sound blocked until a tap starts it once. Call this inside a click. */
export function unlockSound() {
  stopSound();
  player ??= new Audio();
  player.src = silentSound;
  player.play().catch((error: unknown) => console.warn('Sound is still blocked', error));
}

export function playSound(url: string, speed = 1): Promise<HowItEnded> {
  stopSound();
  const audio = (player ??= new Audio());
  return new Promise((resolve) => {
    const done = (how: HowItEnded) => {
      if (finish !== done) return;
      finish = null;
      audio.onended = audio.onerror = null;
      resolve(how);
    };
    finish = done;
    audio.onended = () => done('ended');
    audio.onerror = () => done('failed');
    // Loading a new sound goes back to the default speed, so both are set.
    audio.defaultPlaybackRate = speed;
    audio.src = url;
    audio.playbackRate = speed;
    audio.play().catch(() => done('failed'));
  });
}

/** Plays a recorded course line. */
export const playLine = (code: LanguageCode, ml: string, voice: Voice = 'female', speed = 1) => playSound(soundPath(code, { ml, voice }), speed);
