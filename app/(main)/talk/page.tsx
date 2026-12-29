'use client';
import Link from 'next/link';
import { FaceArt } from '@/components/FaceArt';
import { Icon } from '@/components/Icon';
import { firstName, isAssignmentOpen } from '@/lib/course';
import { useCourse } from '@/lib/currentCourse';
import { useProgress } from '@/lib/progress';

export default function TalkPage() {
  const { progress } = useProgress();
  const { assignments, moduleById } = useCourse();
  return (
    <div className="pg">
      <header><h1>Talk</h1><p className="dim">The scene is fixed, the talk isn&apos;t. Reach your goal without switching to English.</p></header>
      <div className="g3">
        {assignments.map((assignment) => {
          const isOpen = isAssignmentOpen(assignment, progress.doneLessons, progress.isEverythingOpen);
          const inside = (
            <>
              <div className="hd"><FaceArt face={assignment.face} />{isOpen ? null : <span className="ic"><Icon name="lock" /></span>}</div>
              <div><h2 className="h3">{assignment.name}</h2><p>{assignment.goal}</p></div>
              <span className="go">{isOpen ? <>Talk to {firstName(assignment.person)} <Icon name="go" /></> : `Do the first three lessons of “${moduleById(assignment.opensAfterModule)?.name ?? ''}” to open`}</span>
            </>
          );
          return isOpen ? <Link key={assignment.id} className="card" href={`/call/${assignment.id}`}>{inside}</Link> : <div key={assignment.id} className="card shut">{inside}</div>;
        })}
      </div>
      <div className="band"><div><h2>Your own situation</h2><p>Describe anything. The AI plays the other person.</p></div><Link className="btn" href="/own">Describe it</Link></div>
    </div>
  );
}
