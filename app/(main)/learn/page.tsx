'use client';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { lessonKey, lessonsPerModule, moduleById, modules, nextLesson, stages, type CourseModule } from '@/lib/course';
import { useProgress } from '@/lib/progress';

const parts = Array.from({ length: lessonsPerModule }, (_, part) => part);

function ModuleCard({ module, doneLessons, isCallDone, nextPart }: { module: CourseModule; doneLessons: string[]; isCallDone: boolean; nextPart: number | null }) {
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
        <Link href={`/call/${module.id}`} className={isCallDone ? 'y' : ''} aria-label={`${module.name}, practice call${isCallDone ? ', done' : ''}`}><Icon name="mic" />Call</Link>
      </div>
    </div>
  );
}

export default function LearnPage() {
  const { progress } = useProgress();
  const next = nextLesson(progress.doneLessons, progress.startModule) ?? nextLesson(progress.doneLessons);
  return (
    <div className="pg">
      <header><h1>Learn</h1><p className="dim">Five-minute lessons. Listen, tap, choose. {modules.length} modules, from your first day in Kerala to real friendships.</p></header>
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
              <ModuleCard key={module.id} module={module} doneLessons={progress.doneLessons} isCallDone={progress.doneCalls.includes(module.id)} nextPart={next?.module.id === module.id ? next.part : null} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
