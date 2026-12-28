'use client';
import { useState } from 'react';
import { LineText } from '@/components/LineText';
import { useCourse } from '@/lib/currentCourse';
import type { Exercise } from '@/lib/lessons';
import { playLine } from '@/lib/sound';

type Pairs = Extract<Exercise, { kind: 'pairs' }>;
type Tapped = { side: 'line' | 'meaning'; ml: string };

export function PairsExercise({ exercise, onDone }: { exercise: Pairs; onDone: () => void }) {
  const { code } = useCourse().language;
  const [matched, setMatched] = useState<string[]>([]);
  const [first, setFirst] = useState<Tapped | null>(null);
  const [missed, setMissed] = useState<Tapped | null>(null);
  const isSame = (one: Tapped | null, side: Tapped['side'], ml: string) => one?.side === side && one.ml === ml;

  function tap(side: Tapped['side'], ml: string) {
    if (side === 'line') void playLine(code, ml);
    setMissed(null);
    if (!first || first.side === side) return setFirst({ side, ml });
    setFirst(null);
    if (first.ml !== ml) return setMissed({ side, ml });
    const next = [...matched, ml];
    setMatched(next);
    if (next.length === exercise.lines.length) onDone();
  }
  const look = (side: Tapped['side'], ml: string) => `pair ${isSame(first, side, ml) ? 'on' : ''} ${isSame(missed, side, ml) ? 'no' : ''}`;

  return (
    <>
      <h1>{exercise.title}</h1>
      <div className="opts c2">
        {exercise.lines.map((line, row) => {
          const meaning = exercise.meanings[row];
          return [
            <button key={`line ${line.ml}`} className={look('line', line.ml)} disabled={matched.includes(line.ml)} aria-pressed={isSame(first, 'line', line.ml)} onClick={() => tap('line', line.ml)}><LineText line={line} /></button>,
            meaning ? <button key={`meaning ${meaning.ml}`} className={look('meaning', meaning.ml)} disabled={matched.includes(meaning.ml)} aria-pressed={isSame(first, 'meaning', meaning.ml)} onClick={() => tap('meaning', meaning.ml)}><b className="big-text">{meaning.en}</b></button> : null,
          ];
        })}
      </div>
      <p className="dim" role="status">{missed ? "Those two don't go together. Try another." : `${matched.length} of ${exercise.lines.length} pairs`}</p>
    </>
  );
}
