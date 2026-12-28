'use client';
import Link from 'next/link';
import { useState } from 'react';
import { LessonPlayer } from '@/components/lesson/LessonPlayer';
import { LineText } from '@/components/LineText';
import { ScreenState } from '@/components/ScreenState';
import { useCourse } from '@/lib/currentCourse';
import { buildWordQuiz, type Exercise } from '@/lib/lessons';
import { useProgress } from '@/lib/progress';

export default function WordsPage() {
  const { progress, isReady } = useProgress();
  const course = useCourse();
  const [quiz, setQuiz] = useState<Exercise[] | null>(null);
  const { words } = progress;
  if (quiz) return <LessonPlayer exercises={quiz} onClose={() => setQuiz(null)} onFinish={() => setQuiz(null)} />;
  return (
    <div className="pg">
      <header className="acts apart">
        <div><h1>My words</h1><p className="dim">Lines you missed and words you saved while talking. Two right answers in a row and a card leaves.</p></div>
        {words.length ? <button className="btn" onClick={() => setQuiz(buildWordQuiz(course, words))}>Quiz me on these</button> : null}
      </header>
      {!isReady ? <ScreenState kind="loading" /> : words.length ? (
        <div className="g3">{words.map((word) => <div key={word.ml} className="opt"><LineText line={word} /><span className="strong">{word.en}</span><span>{word.why}</span></div>)}</div>
      ) : <ScreenState kind="empty" title="Nothing here yet" text="Talk to someone. Lines you miss and words you save land here." action={<Link className="btn" href="/talk">Find a conversation</Link>} />}
    </div>
  );
}
