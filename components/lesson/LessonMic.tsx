'use client';
import { useEffect, useRef, useState } from 'react';
import { PrivacyNote } from '@/components/PrivacyNote';
import { askCheck, askHear, RequestFailed } from '@/lib/api';
import type { CourseLine } from '@/lib/course';
import { useCourse } from '@/lib/currentCourse';
import { changeProgress, getProgress } from '@/lib/progress';
import { canRecord, recordLine, releaseMic, type Recording } from '@/lib/recorder';
import { stopSound } from '@/lib/sound';
import type { CheckAnswer } from '@/lib/talkTypes';

type Mic =
  | { step: 'ready' | 'asking' | 'listening' | 'checking' }
  | { step: 'heard'; heard: string; check: CheckAnswer }
  | { step: 'problem'; text: string };

/** "Say it, if you like". It says what it heard, and never stops the learner from carrying on. */
export function LessonMic({ line }: { line: CourseLine }) {
  const { code } = useCourse().language;
  const [mic, setMic] = useState<Mic>({ step: 'ready' });
  const recording = useRef<Recording | null>(null);
  const isGone = useRef(false);

  useEffect(() => {
    isGone.current = false;
    return () => {
      isGone.current = true;
      recording.current?.stop();
      releaseMic();
    };
  }, []);

  async function listen() {
    stopSound();
    if (!canRecord()) return setMic({ step: 'problem', text: "This browser can't use a mic here. You can carry on without it." });
    setMic({ step: 'listening' });
    recording.current = recordLine();
    const heard = await recording.current.result;
    recording.current = null;
    releaseMic();
    if (isGone.current || heard.kind === 'stopped') return;
    if (heard.kind === 'blocked') return setMic({ step: 'problem', text: "I can't use your mic. Allow it in your browser, or just carry on." });
    if (heard.kind === 'silence') return setMic({ step: 'problem', text: "I didn't hear anything. Try again a little louder, or carry on." });
    setMic({ step: 'checking' });
    try {
      const text = await askHear(code, heard.sound);
      if (isGone.current) return;
      if (!text) return setMic({ step: 'problem', text: "I didn't catch any words. Try again, or carry on." });
      const check = await askCheck(code, line.id, text);
      if (!isGone.current) setMic({ step: 'heard', heard: text, check });
    } catch (error) {
      if (!isGone.current) setMic({ step: 'problem', text: `${error instanceof RequestFailed ? error.message : "I couldn't check that one."} Try again, or carry on.` });
    }
  }

  function begin() {
    if (!getProgress().hasAgreedToMic) return setMic({ step: 'asking' });
    void listen();
  }
  function agree() {
    changeProgress((progress) => ({ ...progress, hasAgreedToMic: true }));
    void listen();
  }

  if (mic.step === 'asking') {
    return (
      <div className="msg good stack">
        <PrivacyNote />
        <div className="acts"><button className="btn" onClick={agree}>Okay, use my mic</button><button className="btn alt" onClick={() => setMic({ step: 'ready' })}>Not now</button></div>
      </div>
    );
  }
  const label = { ready: 'Say it, if you like', listening: 'Done talking', checking: 'Checking...', heard: 'Say it again', problem: 'Try again' }[mic.step];
  return (
    <div className="acts">
      <button className={`btn alt ${mic.step === 'listening' ? 'live' : ''}`} onClick={mic.step === 'listening' ? () => recording.current?.done() : begin} disabled={mic.step === 'checking'}>{label}</button>
      <span className="note" role="status"><MicNote mic={mic} line={line} /></span>
    </div>
  );
}

function MicNote({ mic, line }: { mic: Mic; line: CourseLine }) {
  const { code } = useCourse().language;
  if (mic.step === 'problem') return mic.text;
  if (mic.step === 'ready') return <span className="dim">Try it out loud. I tell you what I heard.</span>;
  if (mic.step === 'listening') return 'Listening...';
  if (mic.step !== 'heard') return null;
  const { works, meaning, ro } = mic.check;
  const heard = <>Heard <b>“{ro} · <span lang={code}>{mic.heard}</span>”</b>.</>;
  if (works) return <>{heard} That works.</>;
  return <>{heard} {meaning ? `That means “${meaning}”.` : "I couldn't make sense of that."} This line means “{line.en}”. Try again, or carry on.</>;
}
