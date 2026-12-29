'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AutoArt } from '@/components/AutoArt';
import { BookAndStreet } from '@/components/BookAndStreet';
import { keepForOwnPage, SituationBox } from '@/components/OwnSituation';
import { chooseLanguage, useLanguage } from '@/lib/languageChoice';
import { languages } from '@/lib/languages';
import { useProgress } from '@/lib/progress';

export default function LandingPage() {
  const router = useRouter();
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
            <Link className="btn plain" href="/level">Start with lessons</Link>
            <Link className="btn plain" href="/call/1">Skip to a conversation</Link>
          </div>
        </div>
        <div className="rt">
          <div className="try">
            <h2>Try it now</h2>
            <SituationBox label={`What do you need to say in ${name}, and to whom?`} button="See who you'll meet" ideaCount={2} onScene={(scene) => { keepForOwnPage(scene); router.push('/own'); }} />
          </div>
          <AutoArt />
        </div>
      </div>
      <BookAndStreet />
    </main>
  );
}
