'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { LessonPlayer, type LessonScore } from '@/components/lesson/LessonPlayer';
import { ScreenState } from '@/components/ScreenState';
import { TopBar } from '@/components/TopBar';
import { useCourse } from '@/lib/currentCourse';
import { buildLevelCheck, type Exercise } from '@/lib/lessons';
import { changeProgress, useProgress } from '@/lib/progress';

const rightToSkip = 5;
const friendsModule = 21;

export default function CheckPage() {
  const { isReady } = useProgress();
  if (!isReady) return <main className="pg ex"><ScreenState kind="loading" /></main>;
  return <LevelCheck />;
}

function LevelCheck() {
  const router = useRouter();
  const course = useCourse();
  const [exercises] = useState<Exercise[]>(() => buildLevelCheck(course));
  const [score, setScore] = useState<LessonScore | null>(null);
  if (!score) {
    return <LessonPlayer exercises={exercises} isCheck onClose={() => router.push('/level')} onFinish={(result) => {
      const knowsBasics = result.right >= rightToSkip;
      changeProgress((progress) => ({ ...progress, startModule: knowsBasics ? friendsModule : 1, isEverythingOpen: progress.isEverythingOpen || knowsBasics }));
      setScore(result);
    }} />;
  }
  const knowsBasics = score.right >= rightToSkip;
  return (
    <main className="pg">
      <TopBar title={`You knew ${score.right} of ${score.asked}`} backTo="/level" />
      <p>{knowsBasics ? 'You know the basics, so every conversation is open. Start with the lessons on making friends.' : "Start from day 1. You'll move fast through what you know."}</p>
      <div className="acts">
        <Link className="btn" href={`/lesson/${knowsBasics ? friendsModule : 1}/1`}>Start here</Link>
        <Link className="btn alt" href="/learn">See all modules</Link>
      </div>
    </main>
  );
}
