import { FaceArt } from '@/components/FaceArt';
import { PrivacyNote } from '@/components/PrivacyNote';
import { TopBar } from '@/components/TopBar';
import { firstName, type Scene } from '@/lib/course';
import { useCourse } from '@/lib/currentCourse';
import { patience } from '@/lib/settings';

/** What moves the patience meter, in plain words. */
const moves = [['Said like a local', patience.change.natural], ['Longer than needed', patience.change.too_long], ['Like a textbook', patience.change.textbook], ['Not clear', patience.change.unclear], ['All in English', patience.change.english]] as const;

type Props = { scene: Scene; isHelpOn: boolean; onHelp: (isOn: boolean) => void; onStart: () => void; onBack: () => void; onChange?: () => void };

export function CallSetup({ scene, isHelpOn, onHelp, onStart, onBack, onChange }: Props) {
  const { askForHelp, language } = useCourse();
  return (
    <div className="pg">
      <TopBar title={scene.name} onBack={onBack} />
      <div className="g2">
        <div className="stack">
          <div className="card">
            <div className="person"><FaceArt face={scene.face} /><div><h2 className="h3">{scene.person}</h2><p className="dim">Where: {scene.place}</p></div></div>
            <div><p className="dim">Your goal</p><h2>{scene.goal}</h2></div>
            <div><p className="dim">Who else is here</p><p>{scene.others}</p></div>
            {onChange ? <button className="link start" onClick={onChange}>Change the scene</button> : null}
          </div>
          <button className="btn wide" onClick={onStart}>Start the call</button>
          <PrivacyNote />
        </div>
        <div className="stack roomy">
          {scene.isPractice ? <p>A three-minute chat that leans on the words from your lessons. There&apos;s no patience meter, so take your time.</p> : (
            <div className="stack">
              {scene.id !== 'own' ? <p>Use phrases from your lessons. None yet? <b>I&apos;m stuck</b> also shows lines you could say.</p> : null}
              <h3>Help</h3>
              <div className="seg" role="group" aria-label="Help">
                <button aria-pressed={isHelpOn} onClick={() => onHelp(true)}>Help on</button>
                <button aria-pressed={!isHelpOn} onClick={() => onHelp(false)}>Help off</button>
              </div>
              <p className="dim">{isHelpOn ? 'You see what each reply means, and nobody loses patience.' : "No meanings, and there's a patience meter. At zero they switch to English."}</p>
              {isHelpOn ? null : (
                <div className="opt stack">
                  <p><b>{firstName(scene.person)}&apos;s patience</b></p>
                  <div className="bar" aria-hidden="true"><i style={{ width: `${patience.start}%` }} /></div>
                  <ul className="moves">{moves.map(([what, points]) => <li key={what}>{what}<b>{points > 0 ? '+' : '−'}{Math.abs(points)}</b></li>)}</ul>
                </div>
              )}
            </div>
          )}
          <p>Lost? Tap <b>I&apos;m stuck</b> to see what they said word by word, or just say <b>{askForHelp.ro}</b> (<span lang={language.code}>{askForHelp.ml}</span>) and they&apos;ll explain. It never costs patience.</p>
          <p>You talk, they talk back. Your browser will ask to use your mic. Without one, you tap the line you&apos;d say.</p>
        </div>
      </div>
    </div>
  );
}
