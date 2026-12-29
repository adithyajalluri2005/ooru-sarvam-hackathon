'use client';
import { useEffect, useRef, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { askHear, askSpeak, askTalk } from '@/lib/api';
import { CallSession, type CallTools, type Ending } from '@/lib/callSession';
import type { Course, Scene } from '@/lib/course';
import { useCourse } from '@/lib/currentCourse';
import { changeProgress, getProgress, withItem, withMissedWord, withToday } from '@/lib/progress';
import { canRecord, recordLine, releaseMic } from '@/lib/recorder';
import { playSound, stopSound, unlockSound } from '@/lib/sound';
import { CallResult } from './CallResult';
import { CallScreen } from './CallScreen';
import { CallSetup } from './CallSetup';

const toolsFor = ({ language: { code } }: Course): CallTools => ({
  talk: (request) => askTalk(code, request), hear: (sound) => askHear(code, sound), speak: (...said) => askSpeak(code, ...said),
  play: playSound, stopPlaying: stopSound, record: recordLine, releaseMic,
  now: () => Date.now(), wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)), newId: () => crypto.randomUUID(),
});
const anyOf = (items: string[]) => items[Math.floor(Math.random() * items.length)] ?? '';

function saveEnding(scene: Scene, ending: Ending) {
  const isWon = ending.kind === 'goal';
  changeProgress((progress) => ({
    ...withToday(progress),
    longestTalkMs: Math.max(progress.longestTalkMs, ending.lastedMs),
    goalsReached: progress.goalsReached + (isWon ? 1 : 0),
    doneCalls: isWon && scene.isPractice ? withItem(progress.doneCalls, Number(scene.id)) : progress.doneCalls,
  }));
}

/** Setup, then the call, then the result. One page, so nothing gets lost in between. */
export function CallFlow({ scene, onBack, onChange }: { scene: Scene; onBack: () => void; onChange?: () => void }) {
  const course = useCourse();
  const [session, setSession] = useState<CallSession | null>(null);
  const [isOver, setOver] = useState(false);
  const [isHelpOn, setHelpOn] = useState(true);
  const current = useRef<CallSession | null>(null);
  useEffect(() => () => current.current?.leave(), []);

  /** Runs inside the click, because phones only allow sound that a tap has started. */
  function start() {
    current.current?.leave();
    unlockSound();
    const progress = getProgress();
    const made = new CallSession(
      {
        course, scene, twist: anyOf(scene.twists), isHelpOn: scene.isPractice || isHelpOn, hasMic: canRecord(),
        knownLines: progress.doneLines, missedWords: progress.words.slice(0, 3).map((word) => word.ro), lastOpenings: progress.openings,
      },
      toolsFor(course),
      {
        onMissed: (better) => changeProgress((before) => withMissedWord(before, better, `You missed this in ${scene.name}`)),
        onOpening: (ml) => changeProgress((before) => ({ ...before, openings: [ml, ...before.openings].slice(0, 3) })),
        onEnd: (ending) => {
          saveEnding(scene, ending);
          setOver(true);
        },
      },
    );
    changeProgress((before) => ({ ...before, hasAgreedToMic: true }));
    current.current = made;
    setOver(false);
    setSession(made);
    void made.start();
  }
  function backToSetup() {
    current.current = null;
    setSession(null);
    setOver(false);
  }

  if (session && !isOver) return <CallScreen session={session} onLeft={backToSetup} />;
  return (
    <AppShell>
      {session ? <CallResult session={session} onAgain={start} onBack={onBack} /> : <CallSetup scene={scene} isHelpOn={isHelpOn} onHelp={setHelpOn} onStart={start} onBack={onBack} onChange={onChange} />}
    </AppShell>
  );
}
