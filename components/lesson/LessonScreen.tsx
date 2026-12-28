'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AutoArt } from '@/components/AutoArt';
import { ScreenState } from '@/components/ScreenState';
import { assignments, isModuleDone, lessonKey, lessonsPerModule, moduleById, stageCalls } from '@/lib/course';
import { buildLesson } from '@/lib/lessons';
import { changeProgress, useProgress, withItem } from '@/lib/progress';
import { LessonPlayer } from './LessonPlayer';

export function LessonScreen({ moduleId, part }: { moduleId: number; part: number }) {
  const router = useRouter();
  const { isReady } = useProgress();
  const [isFinished, setFinished] = useState(false);
  if (isFinished) return <LessonDone moduleId={moduleId} part={part} />;
  // The questions are shuffled, so they are only made in the browser.
  if (!isReady) return <main className="pg ex"><ScreenState kind="loading" /></main>;
  return <Player moduleId={moduleId} part={part} onClose={() => router.push('/learn')} onFinish={() => setFinished(true)} />;
}

function Player({ moduleId, part, onClose, onFinish }: { moduleId: number; part: number; onClose: () => void; onFinish: () => void }) {
  const [exercises] = useState(() => buildLesson(moduleId, part));
  function finish() {
    changeProgress((progress) => {
      // Cards that are only heard count as learnt too.
      const taught = exercises.flatMap((exercise) => (exercise.kind === 'card' ? [exercise.line.id] : []));
      return { ...progress, doneLessons: withItem(progress.doneLessons, lessonKey(moduleId, part)), doneLines: [...new Set([...progress.doneLines, ...taught])] };
    });
    onFinish();
  }
  return <LessonPlayer exercises={exercises} onClose={onClose} onFinish={finish} />;
}

function LessonDone({ moduleId, part }: { moduleId: number; part: number }) {
  const { progress } = useProgress();
  const courseModule = moduleById(moduleId);
  if (!courseModule) return null;
  const isDone = isModuleDone(progress.doneLessons, moduleId);
  const opened = assignments.find((assignment) => assignment.opensAfterModule === moduleId);
  const nextPart = Array.from({ length: lessonsPerModule }, (_, index) => index).find((index) => !progress.doneLessons.includes(lessonKey(moduleId, index)));
  return (
    <main className="pg">
      <div className="g2 middle">
        <div className="share bare"><AutoArt /></div>
        <div className="stack">
          <h1>{isDone ? `${courseModule.name}: done` : `Lesson ${part + 1} done`}</h1>
          <p>{isDone ? `Try this today: ${courseModule.task}` : 'A few more minutes and this module is yours.'}</p>
          {isDone ? <p className="msg good"><b>One habit to keep.</b> {courseModule.pattern}</p> : null}
          {isDone && opened ? <p>New conversation open: <Link className="link" href={`/call/${opened.id}`}>{opened.name}</Link>.</p> : null}
          <div className="acts">
            {!isDone && nextPart !== undefined ? <Link className="btn" href={`/lesson/${moduleId}/${nextPart + 1}`}>Next lesson</Link>
              : stageCalls.has(moduleId) ? <Link className="btn" href={`/call/${moduleId}`}>Use it all in a call</Link>
                : <Link className="btn" href={`/lesson/${moduleId + 1}/1`}>Next module</Link>}
            <Link className="btn alt" href="/learn">All modules</Link>
          </div>
        </div>
      </div>
    </main>
  );
}
