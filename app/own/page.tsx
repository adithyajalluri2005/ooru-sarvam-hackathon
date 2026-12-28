'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { CallFlow } from '@/components/call/CallFlow';
import { TopBar } from '@/components/TopBar';
import { askScene, RequestFailed } from '@/lib/api';
import { useCourse } from '@/lib/currentCourse';
import { sceneFromOwn, type OwnScene } from '@/lib/course';
import { inputLimits } from '@/lib/settings';

const ideas = ['My landlord wants the rent early', "Meeting my friend's mother for the first time", 'Asking a neighbour for help with a parcel', "Telling a doctor's receptionist I'm late"];
const fields = [['person', "Who you're talking to", 120], ['place', 'Where', 120], ['goal', 'Your goal', 200], ['others', 'Who else is there', 80]] as const;

export default function OwnSituationPage() {
  const router = useRouter();
  const { code } = useCourse().language;
  const [situation, setSituation] = useState('');
  const [scene, setScene] = useState<OwnScene | null>(null);
  const [isChecked, setChecked] = useState(false);
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  async function setTheScene() {
    const typed = situation.trim();
    if (isBusy) return;
    if (!typed) return setProblem('Type a situation, or tap one of these.');
    setProblem('');
    setBusy(true);
    try {
      const answer = await askScene(code, typed);
      if (answer.isBlocked) setProblem("DesiLingo can't play that one. Try another situation.");
      else setScene(answer.scene);
    } catch (error) {
      setProblem(`${error instanceof RequestFailed ? error.message : "The AI didn't answer."} Try again.`);
    }
    setBusy(false);
  }

  if (scene && isChecked) return <CallFlow scene={sceneFromOwn(scene)} onBack={() => router.push('/talk')} />;
  if (scene) {
    const isFilled = fields.every(([name]) => name === 'others' || scene[name].trim());
    return (
      <AppShell>
        <div className="pg narrow">
          <TopBar title="Is this right?" onBack={() => setScene(null)} />
          <p>Change anything you like.</p>
          <form className="stack roomy" onSubmit={(event) => { event.preventDefault(); if (isFilled) setChecked(true); }}>
            <div className="g2">
              {fields.map(([name, label, longest]) => (
                <label key={name}>{label}<input value={scene[name]} maxLength={longest} onChange={(event) => setScene({ ...scene, [name]: event.target.value })} /></label>
              ))}
            </div>
            <button className="btn" disabled={!isFilled}>Looks right</button>
          </form>
        </div>
      </AppShell>
    );
  }
  return (
    <AppShell>
      <div className="pg">
        <TopBar title="Your situation" backTo="/talk" />
        <div className="g2">
          <form className="stack" onSubmit={(event) => { event.preventDefault(); void setTheScene(); }}>
            <label htmlFor="situation">Who do you need to talk to, and about what?</label>
            <textarea id="situation" rows={5} maxLength={inputLimits.situationCharacters} placeholder="My landlord wants the rent early" value={situation} onChange={(event) => setSituation(event.target.value)} />
            {problem ? <p className="msg bad" role="alert">{problem}</p> : null}
            <p className="dim">The AI turns it into a scene. You can change it before you start.</p>
            <button className="btn" disabled={isBusy}>{isBusy ? 'Setting the scene...' : 'Set the scene'}</button>
          </form>
          <div className="stack">
            <h3>Or start from one of these</h3>
            <div className="chips">{ideas.map((idea) => <button key={idea} onClick={() => { setSituation(idea); setProblem(''); }}>{idea}</button>)}</div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
