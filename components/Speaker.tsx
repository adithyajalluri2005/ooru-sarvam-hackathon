'use client';
import { useState } from 'react';
import type { Voice } from '@/lib/course';
import { useCourse } from '@/lib/currentCourse';
import { playLine } from '@/lib/sound';
import { slowReplay } from '@/lib/settings';
import { Icon } from './Icon';

/** Plays a recorded course line. "Slow" is the same recording, slowed down. */
export function Speaker({ ml, voice = 'female' }: { ml: string; voice?: Voice }) {
  const { code } = useCourse().language;
  const [hasFailed, setHasFailed] = useState(false);
  const play = async (speed: number) => setHasFailed((await playLine(code, ml, voice, speed)) === 'failed');
  return (
    <div className="stack">
      <div className="spk">
        <button onClick={() => play(1)}><Icon name="play" />Listen</button>
        <button onClick={() => play(slowReplay)}>Slow</button>
      </div>
      {hasFailed ? <p className="dim" role="status">The sound didn&apos;t play. Tap Listen to try again.</p> : null}
    </div>
  );
}
