'use client';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { FaceArt } from '@/components/FaceArt';
import { Icon, type IconName } from '@/components/Icon';
import { LineText } from '@/components/LineText';
import type { CallSession, CallState, SpokenLine } from '@/lib/callSession';
import { firstName, type Line } from '@/lib/course';
import { useCourse } from '@/lib/currentCourse';
import { verdictNames } from '@/lib/patience';

const looks = { ringing: '', thinking: 'think', talking: 'talk', listening: 'listen', problem: '', over: '' };

/** "Okay" ends an explanation. */
const okayLine = '1.4';

function statusOf({ phase, hasMic, isMuted, problem, notice, helpWith }: CallState, okay: string) {
  if (problem) return problem.text;
  if (phase === 'ringing') return 'Ringing';
  if (phase === 'talking') return helpWith ? 'Explaining' : 'Talking';
  if (phase === 'thinking') return notice || 'Thinking';
  if (helpWith && hasMic && !isMuted) return `Ask anything, or say ${okay}`;
  if (!hasMic) return "Your turn. Tap the line you'd say";
  return isMuted ? 'Mic is off' : 'Your turn, just talk';
}

export function CallScreen({ session, onLeft }: { session: CallSession; onLeft: () => void }) {
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  const { scene, isHelpOn } = session.settings;
  const okay = useCourse().lineById(okayLine);
  const { phase, lines, helpWith, hasMic, isMuted, isTextShown, isHintShown, problem, notice, suggestions, patience } = state;
  const name = firstName(scene.person);
  const latest = lines.findLast((line) => !line.isLearner);
  // While a line is being explained, that line stays on the screen.
  const theirs = helpWith ?? latest;
  const mine = lines.filter((line) => line.isLearner).at(-1);
  const isListening = phase === 'listening';
  const showsHelp = (isHintShown || helpWith !== null) && theirs !== undefined && (isListening || phase === 'talking');
  const showsLines = isHintShown && showsHelp || (isListening && !hasMic);
  const showsMine = phase === 'thinking' && lines.at(-1)?.isLearner;

  return (
    <main className={`call ${looks[phase]}`}>
      <header>
        <div><p>{scene.goal}{state.isGoalReached ? ' ✓' : ''}</p><Clock since={session.startedAt} /></div>
        {isHelpOn ? <p className="mood">Practice, no pressure</p> : (
          <div className="mood"><p>{name}&apos;s patience</p><div className="bar" role="meter" aria-label="Patience" aria-valuemin={0} aria-valuemax={100} aria-valuenow={patience}><i style={{ width: `${patience}%` }} /></div></div>
        )}
      </header>
      <div className="who">
        <div className="av"><FaceArt face={scene.face} /></div>
        <h1>{name}</h1>
        <p className="stt" role="status">{statusOf(state, okay.ro)}</p>
        {isListening && theirs?.cue ? <p className="nud">{theirs.cue}</p> : null}
        <div className="cap" aria-live="polite">
          {showsHelp ? null : showsMine && mine ? <><LineText line={mine.line} size="big" /><p>You</p></> : theirs && isTextShown ? <><LineText line={theirs.line} size="big" />{isHelpOn ? <p>{theirs.line.en}</p> : null}</> : null}
        </div>
        {notice && phase !== 'thinking' ? <p className="nud">{notice}</p> : null}
        {isHelpOn && mine?.verdict && mine.verdict !== 'natural' && phase !== 'thinking' ? (
          <div className="nud"><b>{verdictNames[mine.verdict]}</b>{mine.better ? <> Another way: {mine.better.ro} · <span lang={session.settings.course.language.code}>{mine.better.ml}</span></> : null}</div>
        ) : null}
      </div>
      <div className="stack">
        {problem?.canRetry ? <button className="btn center" onClick={session.retry}>Try again</button> : null}
        {showsHelp ? <Help spoken={theirs} explanation={helpWith && latest?.isExplanation ? latest.line : null} isListening={isListening} session={session} /> : null}
        {showsLines ? (
          <div className="lines">
            {suggestions.map((line) => <button key={line.ml} disabled={!isListening} onClick={() => session.tapLine(line)}><LineText line={line} />{isHelpOn || showsHelp ? line.en : ''}</button>)}
          </div>
        ) : null}
        {hasMic && !isMuted && !showsHelp ? <button className="btn center done" disabled={!isListening} onClick={session.doneTalking}>Done talking</button> : null}
        <div className="ctl">
          <Control icon="mic" look={`m ${isListening && hasMic && !isMuted ? 'on' : ''}`} isPressed={isMuted} isDisabled={!hasMic} onClick={session.toggleMute}>{isMuted ? 'Unmute' : 'Mute'}</Control>
          <Control icon="play" isDisabled={!isListening} onClick={session.sayAgain}>Say again</Control>
          <Control icon="talk" isPressed={isTextShown} onClick={session.toggleText}>Text</Control>
          <Control icon="words" isPressed={isHintShown} onClick={session.toggleHint}>I&apos;m stuck</Control>
          <Control icon="x" look="e" onClick={() => { if (!session.hangUp()) onLeft(); }}>End</Control>
        </div>
      </div>
    </main>
  );
}

/** What they just said, word by word, and two ways to hear it again. */
function Help({ spoken, explanation, isListening, session }: { spoken: SpokenLine; explanation: Line | null; isListening: boolean; session: CallSession }) {
  const okay = useCourse().lineById(okayLine);
  return (
    <section className="help" aria-label="What they said">
      <LineText line={spoken.line} size="big" />
      <p>{spoken.line.en}</p>
      <div className="acts">
        <button className="btn alt" disabled={!isListening} onClick={session.saySlower}>Slower</button>
        <button className={explanation ? 'btn alt' : 'btn'} disabled={!isListening} onClick={session.askForHelp}>I didn&apos;t understand</button>
        {explanation ? <button className="btn" onClick={session.goOn}>Say it again, I&apos;m ready</button> : null}
      </div>
      {spoken.words?.length ? (
        <ul>{spoken.words.map((word, index) => <li key={index}><LineText line={word} /><span>{word.en}</span></li>)}</ul>
      ) : null}
      {explanation ? <p className="explained">{explanation.ro}</p> : null}
      <p>{explanation ? <>Ask about any word, in any language. Say <b>{okay.ro}</b> (<span lang={session.settings.course.language.code}>{okay.ml}</span>) when you&apos;re ready to answer.</> : 'Or say one of these:'}</p>
    </section>
  );
}

type ControlProps = { icon: IconName; look?: string; isPressed?: boolean; isDisabled?: boolean; onClick: () => void; children: ReactNode };
function Control({ icon, look = '', isPressed, isDisabled = false, onClick, children }: ControlProps) {
  return <button className={look} aria-pressed={isPressed} disabled={isDisabled} onClick={onClick}><i><Icon name={icon} /></i><span>{children}</span></button>;
}

function Clock({ since }: { since: number }) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  return <p className="clock">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</p>;
}
