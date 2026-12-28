'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { ScreenState } from '@/components/ScreenState';
import { TopBar } from '@/components/TopBar';
import { isAssignmentOpen } from '@/lib/course';
import { useCourse } from '@/lib/currentCourse';
import { useProgress } from '@/lib/progress';
import { CallFlow } from './CallFlow';

/** Calls at the end of a stage are never locked. An assignment opens after its module. */
export function CallGate({ sceneId }: { sceneId: string }) {
  const router = useRouter();
  const { progress, isReady } = useProgress();
  const { assignments, moduleById, sceneById } = useCourse();
  const scene = sceneById(sceneId);
  const assignment = assignments.find((one) => one.id === sceneId);
  if (!scene) return null;
  if (!isReady) return <AppShell><div className="pg"><ScreenState kind="loading" /></div></AppShell>;
  if (assignment && !isAssignmentOpen(assignment, progress.doneLessons, progress.isEverythingOpen)) {
    const needed = moduleById(assignment.opensAfterModule);
    return (
      <AppShell>
        <div className="pg">
          <TopBar title={assignment.name} backTo="/talk" />
          <ScreenState kind="empty" title="Not open yet" text={`Do the first three lessons of “${needed?.name ?? ''}” to open this one.`} action={<Link className="btn" href={`/lesson/${assignment.opensAfterModule}/1`}>Go to the lesson</Link>} />
        </div>
      </AppShell>
    );
  }
  return <CallFlow scene={scene} onBack={() => router.push(scene.isPractice ? '/learn' : '/talk')} />;
}
