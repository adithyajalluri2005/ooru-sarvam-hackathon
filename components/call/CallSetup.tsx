import { FaceArt } from '@/components/FaceArt';
import { PrivacyNote } from '@/components/PrivacyNote';
import { TopBar } from '@/components/TopBar';
import type { Scene } from '@/lib/course';

type Props = { scene: Scene; isHelpOn: boolean; onHelp: (isOn: boolean) => void; onStart: () => void; onBack: () => void };

export function CallSetup({ scene, isHelpOn, onHelp, onStart, onBack }: Props) {
  return (
    <div className="pg">
      <TopBar title={scene.name} onBack={onBack} />
      <div className="g2">
        <div className="card">
          <div className="person"><FaceArt face={scene.face} /><div><h2 className="h3">{scene.person}</h2><p className="dim">Where: {scene.place}</p></div></div>
          <div><p className="dim">Your goal</p><h2>{scene.goal}</h2></div>
          <div><p className="dim">Who else is here</p><p>{scene.others}</p></div>
        </div>
        <div className="stack roomy">
          {scene.isPractice ? <p>Try all the phrases from this module in one conversation. You&apos;ll see a hint on each turn.</p> : (
            <div className="stack">
              {scene.id !== 'own' ? <p>Try phrases from this module and earlier lessons in the same conversation.</p> : null}
              <h3>Help</h3>
              <div className="seg" role="group" aria-label="Help">
                <button aria-pressed={isHelpOn} onClick={() => onHelp(true)}>Help on</button>
                <button aria-pressed={!isHelpOn} onClick={() => onHelp(false)}>Help off</button>
              </div>
              <p className="dim">{isHelpOn ? 'You see what each reply means, and nobody loses patience.' : "No meanings, and there's a patience meter. At zero they switch to English."}</p>
            </div>
          )}
          <p>You talk, they talk back. Your browser will ask to use your mic. Without one, you tap the line you&apos;d say.</p>
          <PrivacyNote />
          <button className="btn" onClick={onStart}>Start the call</button>
        </div>
      </div>
    </div>
  );
}
