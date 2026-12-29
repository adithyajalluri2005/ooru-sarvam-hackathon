'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from '@/components/Icon';
import { useCourse } from '@/lib/currentCourse';
import type { LanguageCode } from '@/lib/languages';
import { askedAgain, isQuestion, type Exercise } from '@/lib/lessons';
import { changeProgress, withItem, withMissedWord, withRightAnswer } from '@/lib/progress';
import { playLine, stopSound } from '@/lib/sound';
import { CardExercise } from './CardExercise';
import { PairsExercise } from './PairsExercise';
import { QuestionExerciseView } from './QuestionExerciseView';

export type LessonScore = { right: number; asked: number };
type Props = {
  exercises: Exercise[];
  /** The level check asks each question once and doesn't fill My words. */
  isCheck?: boolean;
  onClose: () => void;
  onFinish: (score: LessonScore) => void;
};

function playAtStart(code: LanguageCode, exercise: Exercise) {
  if (exercise.kind === 'card') return playLine(code, exercise.line.ml);
  if (exercise.kind === 'mean') return playLine(code, exercise.line.ml);
  const before = exercise.kind === 'reply' ? exercise.before.at(-1) : undefined;
  if (exercise.kind === 'reply' && before) return playLine(code, before.ml, exercise.theirVoice);
  return null;
}

export function LessonPlayer({ exercises, isCheck = false, onClose, onFinish }: Props) {
  const { code } = useCourse().language;
  const [steps, setSteps] = useState(exercises);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [arePairsDone, setPairsDone] = useState(false);
  const [score, setScore] = useState<LessonScore>({ right: 0, asked: 0 });
  const exercise = steps[index];

  useEffect(() => {
    const first = steps[index];
    if (first) void playAtStart(code, first);
    return stopSound;
    // Only a new step plays. Adding a missed question to the end must not play this one again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const isSolved = exercise !== undefined && (exercise.kind === 'card' || (exercise.kind === 'pairs' ? arePairsDone : picked !== null));

  function pick(optionIndex: number) {
    if (!exercise || !isQuestion(exercise) || picked !== null) return;
    const option = exercise.options[optionIndex];
    if (!option) return;
    setPicked(optionIndex);
    if (index < exercises.length) setScore(({ right, asked }) => ({ right: right + (option.isRight ? 1 : 0), asked: asked + 1 }));
    if (option.isRight && exercise.kind !== 'mean') void playLine(code, option.ml);
    if (isCheck) return;
    if (!option.isRight) setSteps((all) => [...all, askedAgain(exercise)]);
    if (!('line' in exercise)) return;
    const { line, lineId } = exercise;
    changeProgress((progress) => {
      if (!option.isRight) return withMissedWord(progress, line, 'You mixed this up in a lesson');
      const next = withRightAnswer(progress, line.ml);
      return lineId ? { ...next, doneLines: withItem(next.doneLines, lineId) } : next;
    });
  }

  function goOn() {
    if (!isSolved) return;
    if (index + 1 >= steps.length) return onFinish(score);
    setPicked(null);
    setPairsDone(false);
    setIndex(index + 1);
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (/^[1-4]$/.test(event.key)) pick(Number(event.key) - 1);
      // On a focused button, Enter already clicks it.
      if (event.key === 'Enter' && !(event.target instanceof HTMLElement && event.target.closest('button, a'))) goOn();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!exercise) return null;
  let body: ReactNode;
  if (exercise.kind === 'card') body = <CardExercise key={index} line={exercise.line} />;
  else if (exercise.kind === 'pairs') body = <PairsExercise key={index} exercise={exercise} onDone={() => setPairsDone(true)} />;
  else body = <QuestionExerciseView key={index} exercise={exercise} picked={picked} onPick={pick} />;

  return (
    <main className="pg ex">
      <header className="top">
        <button className="ic" onClick={onClose} aria-label="Close the lesson"><Icon name="x" /></button>
        <div className="bar" role="progressbar" aria-label="Lesson progress" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={index}><i style={{ width: `${(index / steps.length) * 100}%` }} /></div>
      </header>
      <div className="stack roomy">{body}</div>
      <div className="foot">
        <Feedback exercise={exercise} picked={picked} />
        <button className="btn" onClick={goOn} disabled={!isSolved}>Continue</button>
      </div>
    </main>
  );
}

const quoted = (options: { ro: string }[]) => options.map((option) => `“${option.ro}”`).join(' or ');

function Feedback({ exercise, picked }: { exercise: Exercise; picked: number | null }) {
  if (!isQuestion(exercise)) return <span className="dim">{exercise.kind === 'pairs' ? 'Tap a line, then its meaning' : ''}</span>;
  const option = picked === null ? undefined : exercise.options[picked];
  if (!option) return <span className="dim">Pick one</span>;
  const fits = exercise.options.filter((one) => one.isRight);
  const alsoFit = fits.filter((one) => one !== option);
  if (option.isRight) return <p className="msg good" role="status"><b>That works.</b> {alsoFit.length ? `So does ${quoted(alsoFit)}. ` : ''}{exercise.why}</p>;
  const isMeaning = exercise.kind === 'mean';
  return (
    <p className="msg bad" role="status">
      <b>{exercise.kind === 'friend' ? "That's the book version." : 'Not here.'}</b>{' '}
      {isMeaning ? `It means “${exercise.line.en}”. ` : `This fits: ${quoted(fits)}. `}{exercise.why}
    </p>
  );
}
