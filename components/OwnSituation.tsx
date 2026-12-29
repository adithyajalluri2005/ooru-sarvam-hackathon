'use client';
// Typing your own situation: the box on the first page and on its own page, and the scene the AI made from it.
import { useState, type ReactNode } from 'react';
import { TopBar } from '@/components/TopBar';
import { askScene, RequestFailed } from '@/lib/api';
import type { OwnScene } from '@/lib/course';
import { useLanguage } from '@/lib/languageChoice';
import { inputLimits } from '@/lib/settings';

const ideas = ['My landlord wants the rent early', 'Asking a neighbour for help with a parcel', "Meeting my friend's mother for the first time", "Telling a doctor's receptionist I'm late"];
const fields = [['person', "Who you're talking to", 120], ['place', 'Where', 120], ['goal', 'Your goal', 200], ['others', 'Who else is there', 80]] as const;

/** The scene typed on the first page waits here while /own opens. */
let waiting: OwnScene | null = null;
export const keepForOwnPage = (scene: OwnScene) => { waiting = scene; };
export const sceneFromFirstPage = () => waiting;
export const forgetScene = () => { waiting = null; };

type BoxProps = { label: string; button: string; ideaCount?: number; onScene: (scene: OwnScene) => void; children?: ReactNode };

export function SituationBox({ label, button, ideaCount = ideas.length, onScene, children }: BoxProps) {
  const code = useLanguage();
  const [situation, setSituation] = useState('');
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
      if (!answer.isBlocked) return onScene(answer.scene);
      setProblem("DesiLingo can't play that one. Try another situation.");
    } catch (error) {
      setProblem(`${error instanceof RequestFailed ? error.message : "The AI didn't answer."} Try again.`);
    }
    setBusy(false);
  }

  return (
    <form className="stack" onSubmit={(event) => { event.preventDefault(); void setTheScene(); }}>
      <label htmlFor="situation">{label}</label>
      <textarea id="situation" rows={2} maxLength={inputLimits.situationCharacters} placeholder="A landlord, a doctor, a shop: anything" value={situation} onChange={(event) => setSituation(event.target.value)} />
      <div className="chips">{ideas.slice(0, ideaCount).map((idea) => <button key={idea} type="button" onClick={() => { setSituation(idea); setProblem(''); }}>{idea}</button>)}</div>
      {problem ? <p className="msg bad" role="alert">{problem}</p> : null}
      {children}
      <button className="btn wide" disabled={isBusy}>{isBusy ? 'Setting the scene...' : button}</button>
    </form>
  );
}

/** Nobody has to change the scene, but they can. */
export function SceneForm({ scene: before, onDone, onBack }: { scene: OwnScene; onDone: (scene: OwnScene) => void; onBack: () => void }) {
  const [scene, setScene] = useState(before);
  const isFilled = fields.every(([name]) => name === 'others' || scene[name].trim());
  return (
    <div className="pg narrow">
      <TopBar title="Change the scene" onBack={onBack} />
      <form className="stack roomy" onSubmit={(event) => { event.preventDefault(); if (isFilled) onDone(scene); }}>
        <div className="g2">
          {fields.map(([name, title, longest]) => (
            <label key={name}>{title}<input value={scene[name]} maxLength={longest} onChange={(event) => setScene({ ...scene, [name]: event.target.value })} /></label>
          ))}
        </div>
        <button className="btn" disabled={!isFilled}>Looks right</button>
      </form>
    </div>
  );
}
