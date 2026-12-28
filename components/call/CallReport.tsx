'use client';
import { useCallback, useEffect, useState } from 'react';
import { LineText } from '@/components/LineText';
import { ScreenState } from '@/components/ScreenState';
import { askReport, RequestFailed } from '@/lib/api';
import type { CallSession } from '@/lib/callSession';
import { firstName } from '@/lib/course';
import { verdictNames } from '@/lib/patience';
import type { ReportAnswer } from '@/lib/talkTypes';

type Report = { state: 'loading' } | { state: 'failed'; text: string } | { state: 'ready'; answer: ReportAnswer };
type Asked = { firstLine: number; answer: Promise<ReportAnswer> };

/** One report per call, however often the page draws itself. */
const asked = new WeakMap<CallSession, Asked>();
function reportFor(session: CallSession): Asked | null {
  const before = asked.get(session);
  if (before) return before;
  const made = session.makeReportRequest();
  if (!made) return null;
  const report = { firstLine: made.firstLine, answer: askReport(session.settings.course.language.code, made.request) };
  asked.set(session, report);
  report.answer.catch(() => asked.delete(session));
  return report;
}

export function CallReport({ session }: { session: CallSession }) {
  const [report, setReport] = useState<Report>({ state: 'loading' });
  const [firstLine, setFirstLine] = useState(0);
  const load = useCallback(async () => {
    const mine = reportFor(session);
    if (!mine) return;
    try {
      const answer = await mine.answer;
      setFirstLine(mine.firstLine);
      setReport({ state: 'ready', answer });
    } catch (error) {
      setReport({ state: 'failed', text: error instanceof RequestFailed ? error.message : 'The report got lost on the way.' });
    }
  }, [session]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the state only changes once the answer is here
  useEffect(() => { void load(); }, [load]);

  const { lines } = session.getState();
  if (!lines.some((line) => line.isLearner)) return null;
  const answer = report.state === 'ready' ? report.answer : null;
  const name = firstName(session.settings.scene.person);
  return (
    <section className="stack roomy">
      <h2>Your report</h2>
      {report.state === 'loading' ? <ScreenState kind="loading" title="Reading through your call..." /> : null}
      {report.state === 'failed' ? <ScreenState kind="failed" title="No report yet" text={`${report.text} Everything you said is still below.`} action={<button className="btn" onClick={() => { setReport({ state: 'loading' }); void load(); }}>Try again</button>} /> : null}
      {answer ? (
        <>
          <p className="big-text">{answer.summary}</p>
          <div className="g3">
            <Points title="What went well" points={answer.wentWell} />
            <Points title="Practise next" points={answer.workOn} />
            <Points title="Try in your next call" points={answer.tryNext ? [answer.tryNext] : []} />
          </div>
        </>
      ) : null}
      <h3>What you both said</h3>
      <div className="stack">
        {lines.map(({ isLearner, line, verdict, better }, index) => {
          const meaning = line.en || answer?.meanings.find((one) => one.index + firstLine === index)?.en;
          return (
            <div key={index} className={`bub ${isLearner ? 'me' : ''}`}>
              <div>
                <span className="dim">{isLearner ? 'You' : name}</span>
                <LineText line={line} />
                {meaning ? <span className="dim">{meaning}</span> : null}
                {isLearner && verdict ? <p className="said-note"><b>{verdictNames[verdict]}</b>{better ? <> Another way: {better.ro} · <span lang={session.settings.course.language.code}>{better.ml}</span></> : null}</p> : null}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Points({ title, points }: { title: string; points: string[] }) {
  if (!points.length) return null;
  return <div className="card"><h3>{title}</h3>{points.map((point) => <p key={point}>{point}</p>)}</div>;
}
