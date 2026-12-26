'use client';
import Link from 'next/link';
import { useState } from 'react';
import { allLines } from '@/lib/course';
import { changeProgress, freshProgress, useProgress } from '@/lib/progress';

export default function MePage() {
  const { progress } = useProgress();
  const [isSure, setSure] = useState(false);
  const longest = Math.round(progress.longestTalkMs / 1000);
  const numbers: [string | number, string][] = [
    [progress.doneLines.length, `of ${allLines.length} lines learnt`],
    [longest > 59 ? `${Math.floor(longest / 60)}:${String(longest % 60).padStart(2, '0')}` : `${longest}s`, 'longest talk'],
    [progress.goalsReached, 'goals reached'],
    [progress.words.length, 'cards to practise'],
  ];
  return (
    <div className="pg">
      <h1>Me</h1>
      <div className="g4">{numbers.map(([number, label]) => <div className="card stat" key={label}><div><b className="big">{number}</b>{label}</div></div>)}</div>
      <div className="band"><div><h2>Check the wording</h2><p>All the Malayalam is a draft. Malayali friends can correct it here.</p></div><Link className="btn" href="/wording">Open the list</Link></div>
      <h2>Settings</h2>
      <div className="acts">
        <button className="btn alt" disabled={progress.isEverythingOpen} onClick={() => changeProgress((before) => ({ ...before, isEverythingOpen: true }))}>{progress.isEverythingOpen ? 'Every conversation is open' : 'Open every conversation'}</button>
        <Link className="btn alt" href="/level">Change my level</Link>
        {isSure ? (
          <>
            <button className="btn" onClick={() => { changeProgress(() => freshProgress); setSure(false); }}>Yes, delete my progress</button>
            <button className="btn alt" onClick={() => setSure(false)}>Keep it</button>
          </>
        ) : <button className="btn alt" onClick={() => setSure(true)}>Reset my progress</button>}
      </div>
    </div>
  );
}
