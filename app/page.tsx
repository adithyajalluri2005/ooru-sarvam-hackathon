'use client';
import Link from 'next/link';
import { AutoArt } from '@/components/AutoArt';
import { chooseLanguage, useLanguage } from '@/lib/languageChoice';
import { languages } from '@/lib/languages';
import { useProgress } from '@/lib/progress';

export default function LandingPage() {
  const { progress } = useProgress();
  const chosen = useLanguage();
  const name = languages.find((one) => one.code === chosen)?.name;
  const hasStarted = progress.doneLines.length > 0 || progress.openings.length > 0;
  return (
    <main className="land">
      <header><div className="logo">DesiLingo</div>{hasStarted ? <Link className="lnk" href="/learn">Continue learning</Link> : null}</header>
      <div className="lg">
        <div className="tx">
          <h1>Talk like you&apos;re from the ooru</h1>
          <p>Learn the few words you need, then talk with an AI local who speaks the way people really do.</p>
          <div className="lp" role="group" aria-label="Language">
            {languages.map(({ code, name: english, nativeName, isBeta }) => (
              <button key={code} className={code === chosen ? 'on' : ''} aria-pressed={code === chosen} onClick={() => chooseLanguage(code)}>
                <b className="ml" lang={code}>{nativeName}</b>{english}{isBeta ? <small className="beta">beta</small> : null}
              </button>
            ))}
          </div>
          <div className="acts">
            <Link className="btn" href="/level">Start with {name}</Link>
            <Link className="btn plain" href="/call/1">Skip to a conversation</Link>
          </div>
        </div>
        <AutoArt />
      </div>
    </main>
  );
}
