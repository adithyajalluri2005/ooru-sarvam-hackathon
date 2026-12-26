'use client';
import { useState } from 'react';
import type { Voice } from '@/lib/course';
import { playLine } from '@/lib/sound';
import type { Speed } from '@/lib/soundFiles';
import { Icon } from './Icon';

/** Plays a recorded course line at normal or slow speed. */
export function Speaker({ ml, voice = 'female' }: { ml: string; voice?: Voice }) {
  const [hasFailed, setHasFailed] = useState(false);
  const play = async (speed: Speed) => setHasFailed((await playLine(ml, voice, speed)) === 'failed');
  return (
    <div className="stack">
      <div className="spk">
        <button onClick={() => play('normal')}><Icon name="play" />Listen</button>
        <button onClick={() => play('slow')}>Slow</button>
      </div>
      {hasFailed ? <p className="dim" role="status">The sound didn&apos;t play. Tap Listen to try again.</p> : null}
    </div>
  );
}
