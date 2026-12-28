'use client';
import { useState } from 'react';
import { LineText } from '@/components/LineText';
import { TopBar } from '@/components/TopBar';
import { isInFirstHalf } from '@/lib/course';
import { useCourse } from '@/lib/currentCourse';
import { languages } from '@/lib/languages';
import { changeProgress, useProgress } from '@/lib/progress';

export default function WordingPage() {
  const { progress } = useProgress();
  const { language, lineById, modules } = useCourse();
  const isBeta = languages.some((one) => one.code === language.code && one.isBeta);
  const [note, setNote] = useState('Then paste it in WhatsApp.');
  const changes = Object.entries(progress.corrections);
  const report = `DesiLingo corrections, ${language.name}\n${changes.map(([id, text]) => `${id} ${lineById(id).en}: ${lineById(id).ro} -> ${text}`).join('\n')}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(report);
      setNote('Copied. Now paste it in WhatsApp.');
    } catch (error) {
      console.warn('Copying was not allowed', error);
      setNote("Your browser didn't allow copying. Select the text below and copy it.");
    }
  }
  function correct(id: string, text: string) {
    changeProgress((before) => {
      const corrections = { ...before.corrections };
      if (text.trim()) corrections[id] = text;
      else delete corrections[id];
      return { ...before, corrections };
    });
  }
  return (
    <div className="pg">
      <TopBar title="Check the wording" backTo="/me" />
      <p>For friends who grew up speaking {language.name}. If you wouldn&apos;t say it like this to a friend, type how you&apos;d say it. Leave the rest.</p>
      <div className="acts"><button className="btn" disabled={!changes.length} onClick={copy}>Copy my {changes.length || ''} {changes.length === 1 ? 'change' : 'changes'}</button><span className="dim" role="status">{note}</span></div>
      {note.startsWith('Your browser') ? <textarea readOnly rows={5} value={report} aria-label="Your changes" /> : null}
      {modules.map((module) => (
        <details className="tr" key={module.id}>
          <summary>{module.id}. {module.name}</summary>
          {module.lines.map((line) => (
            <div className="fix" key={line.id}>
              <span>{line.en}{isBeta || !isInFirstHalf(line.id) ? <small className="beta">beta</small> : null}</span><LineText line={line} />
              <input aria-label={`Better way to say ${line.en}`} placeholder="I'd say..." maxLength={200} value={progress.corrections[line.id] ?? ''} onChange={(event) => correct(line.id, event.target.value)} />
            </div>
          ))}
        </details>
      ))}
    </div>
  );
}
