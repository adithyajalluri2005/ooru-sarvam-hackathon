'use client';
import Link from 'next/link';
import { useState } from 'react';
import { AutoArt } from '@/components/AutoArt';
import { Icon } from '@/components/Icon';
import { LineText } from '@/components/LineText';
import { TopBar } from '@/components/TopBar';
import { askSpeak, RequestFailed } from '@/lib/api';
import type { CallSession, Ending } from '@/lib/callSession';
import { firstName, type Line } from '@/lib/course';
import type { LanguageCode } from '@/lib/languages';
import { verdictNames } from '@/lib/patience';
import { CallReport } from './CallReport';
import { changeProgress, useProgress, withMissedWord } from '@/lib/progress';
import { playSound } from '@/lib/sound';

const titles: Record<Ending['kind'], string> = { goal: 'You did it', time: 'Time to go', patience: 'They switched', ended: 'You ended the call' };
function lasted(ms: number) {
  const seconds = Math.round(ms / 1000);
  return seconds > 59 ? `${Math.floor(seconds / 60)} min ${seconds % 60} s` : `${seconds} s`;
}

export function CallResult({ session, onAgain, onBack }: { session: CallSession; onAgain: () => void; onBack: () => void }) {
  const { progress } = useProgress();
  const { lines, ending } = session.getState();
  const { scene, course } = session.settings;
  const language = course.language.name;
  if (!ending) return null;
  const name = firstName(scene.person);
  const time = lasted(ending.lastedMs);
  const isWon = ending.kind === 'goal';
  const improved = lines.filter((line) => line.isLearner && line.better).slice(0, 3);
  const newWords = [...new Map(lines.flatMap(({ newWord }) => (newWord ? [[newWord.ml, newWord] as const] : []))).values()];
  const hasSpoken = lines.some((line) => line.isLearner);
  // Lines that only asked for help have no verdict.
  const hasNatural = lines.some((line) => line.verdict === 'natural');

  return (
    <div className="pg">
      <TopBar title={titles[ending.kind]} onBack={onBack} />
      <div className="g2">
        <div className="stack">
          <div className="share">
            <p>{isWon ? `Goal reached in ${language} in` : 'I lasted'}</p>
            <p className="big">{time}</p>
            <p>{isWon ? scene.goal : ending.kind === 'patience' ? `in ${language} before ${name} switched to English` : `talking ${language}`}</p>
            <AutoArt />
          </div>
          <ShareButton text={isWon ? `I reached my goal in ${language} in ${time}. ${scene.goal}. #DesiLingo` : `I lasted ${time} in ${language}. #DesiLingo`} />
        </div>
        <div className="stack">
          {improved.length ? (
            <>
              <h2>Other ways to say it</h2>
              {improved.map(({ line, better, verdict }, index) => better && verdict ? (
                <div className="opt" key={index}>
                  <span>You said: {line.ro}{line.ro === line.ml ? '' : <> · <span lang={session.settings.course.language.code} className="inline">{line.ml}</span></>}. {verdictNames[verdict]}</span>
                  <div className="better"><div><LineText line={better} />{better.en ? <span>{better.en}</span> : null}</div><LiveSpeaker code={course.language.code} line={better} voice={scene.voice} /></div>
                </div>
              ) : null)}
              <p className="dim">Saved to My words. You can practise them any time.</p>
            </>
          ) : hasSpoken ? <h2>{ending.kind === 'patience' ? 'Next time, even one word is enough' : hasNatural ? 'They understood every line' : 'Asking for help is part of talking'}</h2> : <h2>You froze. It happens to everyone</h2>}
          {newWords.length ? (
            <>
              <h3>New words you heard</h3>
              <div className="chips">
                {newWords.map((word) => {
                  const isSaved = progress.words.some((saved) => saved.ml === word.ml);
                  return (
                    <button key={word.ml} disabled={isSaved} onClick={() => changeProgress((before) => withMissedWord(before, word, 'You saved this while talking'))}>
                      <b>{isSaved ? 'Saved' : 'Save'}</b> {word.ro} · <span lang={session.settings.course.language.code}>{word.ml}</span>, {word.en}
                    </button>
                  );
                })}
              </div>
            </>
          ) : null}
          <div className="acts">
            <button className="btn" onClick={onAgain}>Try again</button>
            {progress.words.length ? <Link className="btn alt" href="/words">Practise my words</Link> : null}
          </div>
        </div>
      </div>
      <CallReport session={session} />
    </div>
  );
}

function LiveSpeaker({ code, line, voice }: { code: LanguageCode; line: Line; voice: 'male' | 'female' }) {
  const [note, setNote] = useState('');
  async function play() {
    setNote('');
    try {
      if ((await playSound(await askSpeak(code, line.ml, voice))) === 'failed') setNote("The sound didn't play. Try again.");
    } catch (error) {
      setNote(error instanceof RequestFailed ? error.message : "The sound didn't play. Try again.");
    }
  }
  return <div><button className="ic" onClick={play} aria-label={`Listen to ${line.ro}`}><Icon name="play" /></button>{note ? <span role="status">{note}</span> : null}</div>;
}

function ShareButton({ text }: { text: string }) {
  const [note, setNote] = useState('');
  async function share() {
    try {
      if (typeof navigator.share === 'function') return await navigator.share({ text });
      await navigator.clipboard.writeText(text);
      setNote('Copied. Paste it anywhere.');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setNote(`Copy this: ${text}`);
    }
  }
  return <div className="acts"><button className="btn alt" onClick={share}>Share this</button><span className="note dim" role="status">{note}</span></div>;
}
