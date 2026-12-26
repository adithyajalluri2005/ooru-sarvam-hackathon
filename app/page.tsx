'use client';
import Link from 'next/link';
import { AutoArt } from '@/components/AutoArt';
import { useProgress } from '@/lib/progress';

export default function LandingPage() {
  const { progress } = useProgress();
  const hasStarted = progress.doneLines.length > 0 || progress.openings.length > 0;
  return (
    <main className="land">
      <header><div className="logo">DesiLingo</div>{hasStarted ? <Link className="lnk" href="/learn">Continue learning</Link> : null}</header>
      <div className="lg">
        <div className="tx">
          <h1>Talk like you&apos;re from the ooru</h1>
          <p>Learn the few words you need, then talk with an AI local who speaks the way people really do.</p>
          <div className="lp" role="group" aria-label="Language">
            <Link className="on" href="/level"><b className="ml" lang="ml">മലയാളം</b>Malayalam</Link>
            <button disabled><b className="ml" lang="ta">தமிழ்</b>Tamil, coming later</button>
          </div>
          <div className="acts">
            <Link className="btn" href="/level">Start with Malayalam</Link>
            <Link className="btn plain" href="/call/1">Skip to a conversation</Link>
          </div>
        </div>
        <AutoArt />
      </div>
    </main>
  );
}
