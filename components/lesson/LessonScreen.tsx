'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AutoArt } from '@/components/AutoArt';
import { ScreenState } from '@/components/ScreenState';
import { isAssignmentOpen, isModuleDone, lessonKey, lessonsPerModule } from '@/lib/course';
import { useCourse } from '@/lib/currentCourse';
import { buildLesson } from '@/lib/lessons';
import { changeProgress, useProgress, withItem, withToday } from '@/lib/progress';
import { LineText } from '../LineText';
import { LessonMic } from './LessonMic';
import { LessonPlayer } from './LessonPlayer';

export function LessonScreen({ moduleId, part }: { moduleId: number; part: number }) {
  const router = useRouter();
  const { isReady } = useProgress();
  const [learnt, setLearnt] = useState<string[] | null>(null);
  if (learnt) return <LessonDone moduleId={moduleId} part={part} learnt={learnt} />;
  // The questions are shuffled, so they are only made in the browser.
  if (!isReady) return <main className="pg ex"><ScreenState kind="loading" /></main>;
  return <Player moduleId={moduleId} part={part} onClose={() => router.push('/learn')} onFinish={setLearnt} />;
}

function Player({ moduleId, part, onClose, onFinish }: { moduleId: number; part: number; onClose: () => void; onFinish: (learnt: string[]) => void }) {
  const course = useCourse();
  const [exercises] = useState(() => buildLesson(course, moduleId, part));
  function finish() {
    // Cards that are only heard count as learnt too.
    const taught = exercises.flatMap((exercise) => (exercise.kind === 'card' ? [exercise.line.id] : []));
    changeProgress((progress) => ({
      ...withToday(progress), doneLessons: withItem(progress.doneLessons, lessonKey(moduleId, part)), doneLines: [...new Set([...progress.doneLines, ...taught])],
    }));
    onFinish(taught);
  }
  return <LessonPlayer exercises={exercises} onClose={onClose} onFinish={finish} />;
}

function LessonDone({ moduleId, part, learnt }: { moduleId: number; part: number; learnt: string[] }) {
  const { progress } = useProgress();
  const { assignments, lineById, moduleById, stageCalls } = useCourse();
  const courseModule = moduleById(moduleId);
  if (!courseModule) return null;
  const newLines = learnt.map(lineById);
  const toSay = newLines.findLast((line) => line.kind === 'say');
  const isDone = isModuleDone(progress.doneLessons, moduleId);
  const opened = assignments.find((assignment) => assignment.opensAfterModule === moduleId && isAssignmentOpen(assignment, progress.doneLessons, false));
  const doneParts = Array.from({ length: lessonsPerModule }, (_, index) => lessonKey(moduleId, index)).filter((key) => progress.doneLessons.includes(key)).length;
  const nextPart = Array.from({ length: lessonsPerModule }, (_, index) => index).find((index) => !progress.doneLessons.includes(lessonKey(moduleId, index)));
  return (
    <main className="pg">
      <div className="g2 middle">
        <div className="share bare"><AutoArt /></div>
        <div className="stack">
          <h1>{isDone ? `${courseModule.name}: done` : `Lesson ${part + 1} done`}</h1>
          <p>{isDone ? `Try this today: ${courseModule.task}` : `${doneParts} of ${lessonsPerModule} lessons done in this module.`}</p>
          {isDone ? <p className="msg good"><b>One habit to keep.</b> {courseModule.pattern}</p> : null}
          {opened ? <p>You can have this conversation now: <Link className="link" href={`/call/${opened.id}`}>{opened.name}</Link>.</p> : null}
          <div className="acts">
            {!isDone && nextPart !== undefined ? <Link className="btn" href={`/lesson/${moduleId}/${nextPart + 1}`}>Next lesson</Link>
              : stageCalls.has(moduleId) ? <Link className="btn" href={`/call/${moduleId}`}>Use it all in a call</Link>
                : <Link className="btn" href={`/lesson/${moduleId + 1}/1`}>Next module</Link>}
            <Link className="btn alt" href="/learn">All modules</Link>
          </div>
        </div>
      </div>
      {newLines.length ? (
        <section className="stack">
          <h2>What you learnt</h2>
          <div className="g4">{newLines.map((line) => <div key={line.id} className="opt"><LineText line={line} /><span>{line.en}</span></div>)}</div>
        </section>
      ) : null}
      {toSay ? <section className="card"><h2>Now say one out loud</h2><LineText line={toSay} size="big" /><p>{toSay.en}</p><LessonMic line={toSay} /></section> : null}
    </main>
  );
}
