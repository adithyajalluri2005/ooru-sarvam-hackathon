'use client';
import { useState } from 'react';
import { askSpeak } from '@/lib/api';
import { compareCases, compareThinkers, type CompareThinker } from '@/lib/compareCases';
import { useCourse } from '@/lib/currentCourse';
import { playSound, unlockSound } from '@/lib/sound';
import type { TalkAnswer } from '@/lib/talkTypes';
import { LineText } from './LineText';

type Result = { state: 'waiting' } | { state: 'failed' } | { state: 'ready'; tookMs: number; answer: TalkAnswer | null };
const thinkers = Object.keys(compareThinkers) as CompareThinker[];
const nameOf = (index: number, thinker: string) => `${index} ${thinker}`;

async function askOne(index: number, thinker: CompareThinker): Promise<Result> {
  try {
    const response = await fetch('/api/compare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ index, thinker }) });
    if (!response.ok) return { state: 'failed' };
    return { state: 'ready', ...((await response.json()) as { tookMs: number; answer: TalkAnswer | null }) };
  } catch (error) {
    console.warn('The comparison failed', error);
    return { state: 'failed' };
  }
}

export function CompareScreen() {
  const { sceneById } = useCourse();
  const [results, setResults] = useState<Record<string, Result>>({});
  const [votes, setVotes] = useState<Record<number, CompareThinker>>({});

  async function run(thinker: CompareThinker) {
    // One line at a time per AI, as in a real call.
    for (const index of compareCases.keys()) {
      setResults((before) => ({ ...before, [nameOf(index, thinker)]: { state: 'waiting' } }));
      const result = await askOne(index, thinker);
      setResults((before) => ({ ...before, [nameOf(index, thinker)]: result }));
    }
  }
  async function listen(index: number, ml: string) {
    unlockSound();
    await playSound(await askSpeak('ml', ml, sceneById(compareCases[index]?.sceneId ?? '')?.voice ?? 'female'));
  }
  const summary = (thinker: CompareThinker) => {
    const ready = compareCases.map((_, index) => results[nameOf(index, thinker)]).filter((one) => one !== undefined).filter((one) => one.state === 'ready');
    const times = ready.map((one) => one.tookMs).sort((a, b) => a - b);
    const middle = times[Math.floor(times.length / 2)];
    return `${Object.values(votes).filter((vote) => vote === thinker).length} picks · ${ready.length} answered${middle ? ` · usually ${(middle / 1000).toFixed(1)} s` : ''}`;
  };

  return (
    <main className="pg wide">
      <header className="acts apart">
        <div><h1>Which AI talks better?</h1><p className="dim">The same ten moments for all three. Listen, then pick the reply you&apos;d want from a real person.</p></div>
        <button className="btn" onClick={() => thinkers.forEach((thinker) => void run(thinker))}>Ask all three</button>
      </header>
      <div className="g3">{thinkers.map((thinker) => <div key={thinker} className="card"><h2 className="h3">{compareThinkers[thinker]}</h2><p>{summary(thinker)}</p></div>)}</div>
      {compareCases.map((one, index) => (
        <section className="stack" key={one.learner}>
          <div><h2 className="h3">{index + 1}. {one.about}</h2><p className="dim"><span lang="ml">{one.before} → {one.learner}</span></p></div>
          <div className="g3">
            {thinkers.map((thinker) => {
              const result = results[nameOf(index, thinker)];
              const answer = result?.state === 'ready' ? result.answer : null;
              return (
                <div key={thinker} className={`opt ${votes[index] === thinker ? 'ok' : ''}`}>
                  {!result ? <span>{compareThinkers[thinker]}</span> : result.state === 'waiting' ? <span>Thinking...</span> : result.state === 'failed' || !answer ? <span>No usable answer</span> : answer.isBlocked ? <span>Refused</span> : answer.help ? <span>Thought the learner was lost</span> : (
                    <div className="stack">
                      <div><LineText line={answer.reply} /><span>{answer.reply.en}</span></div>
                      <span>Judged: {answer.verdict} · {(result.tookMs / 1000).toFixed(1)} s</span>
                      <div className="chips"><button onClick={() => void listen(index, answer.reply.ml)}>Listen</button><button aria-pressed={votes[index] === thinker} onClick={() => setVotes({ ...votes, [index]: thinker })}>Pick</button></div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </main>
  );
}
