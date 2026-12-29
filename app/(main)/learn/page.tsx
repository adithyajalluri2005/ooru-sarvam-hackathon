'use client';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { firstName, lessonKey, lessonsPerModule, type CourseModule } from '@/lib/course';
import { useCourse } from '@/lib/currentCourse';
import { daysInARow, useProgress } from '@/lib/progress';

const parts = Array.from({ length: lessonsPerModule }, (_, part) => part);

function ModuleCard({ module, doneLessons, nextPart }: { module: CourseModule; doneLessons: string[]; nextPart: number | null }) {
  return (
    <div className={`mod ${nextPart === null ? '' : 'now'}`}>
      <div><h3><small>{module.id}</small> {module.name}</h3><p className="dim">{module.can}</p></div>
      <div className="pips">
        {parts.map((part) => {
          const isDone = doneLessons.includes(lessonKey(module.id, part));
          return (
            <Link key={part} href={`/lesson/${module.id}/${part + 1}`} className={isDone ? 'y' : nextPart === part ? 'n' : ''} aria-label={`${module.name}, lesson ${part + 1}${isDone ? ', done' : ''}`}>
              {isDone ? <Icon name="ok" /> : part + 1}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

/** One call at the end of each stage, when there are enough words for a real chat. */
function StageCall({ moduleId, doneCalls }: { moduleId: number | undefined; doneCalls: number[] }) {
  const { sceneById } = useCourse();
  const scene = moduleId === undefined ? null : sceneById(String(moduleId));
  if (!scene) return null;
  const isDone = doneCalls.includes(Number(scene.id));
  return (
    <div className="mod stage-call">
      <div><h3>Use it all in a call{isDone ? ' ✓' : ''}</h3><p className="dim">{scene.goal}. You&apos;ll talk to {firstName(scene.person)}.</p></div>
      <Link className="btn" href={`/call/${scene.id}`}>{isDone ? 'Call again' : 'Call'}</Link>
    </div>
  );
}

export default function LearnPage() {
  const { language, moduleById, modules, nextLesson, stages } = useCourse();
  const { progress } = useProgress();
  const days = daysInARow(progress);
  const next = nextLesson(progress.doneLessons, progress.startModule) ?? nextLesson(progress.doneLessons);
  return (
    <div className="pg">
      <header><h1>Learn</h1><p className="dim">Five-minute lessons. Listen, tap, choose. {modules.length} modules, from your first day in {language.city} to real friendships.</p></header>
      {days || progress.words.length ? (
        <div className="chips">
          {days ? <span className="pill">{days === 1 ? 'Day 1 done. Come back tomorrow' : `${days} days in a row`}</span> : null}
          {progress.words.length ? <Link className="pill" href="/words">{progress.words.length === 1 ? '1 card' : `${progress.words.length} cards`} to practise</Link> : null}
        </div>
      ) : null}
      {next ? (
        <div className="band">
          <div><h2>{next.module.name}</h2><p>Module {next.module.id}, lesson {next.part + 1} of {lessonsPerModule}</p></div>
          <Link className="btn" href={`/lesson/${next.module.id}/${next.part + 1}`}>{progress.doneLines.length ? 'Continue' : 'Start'}</Link>
        </div>
      ) : null}
      {stages.map((stage, index) => (
        <section className="stack" key={stage.name}>
          <div className={`stage s${index}`}><h2>{stage.name}</h2><p>{stage.can}</p></div>
          <div className="g3">
            {stage.modules.map(moduleById).filter((module) => module !== undefined).map((module) => (
              <ModuleCard key={module.id} module={module} doneLessons={progress.doneLessons} nextPart={next?.module.id === module.id ? next.part : null} />
            ))}
          </div>
          <StageCall moduleId={stage.modules.at(-1)} doneCalls={progress.doneCalls} />
        </section>
      ))}
    </div>
  );
}
