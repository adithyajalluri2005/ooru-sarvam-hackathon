import { FaceArt } from '@/components/FaceArt';
import { LineText } from '@/components/LineText';
import { Speaker } from '@/components/Speaker';
import type { QuestionExercise } from '@/lib/lessons';

type Props = { exercise: QuestionExercise; picked: number | null; onPick: (index: number) => void };

export function QuestionExerciseView({ exercise, picked, onPick }: Props) {
  const isDone = picked !== null;
  return (
    <>
      <h1>{exercise.title}</h1>
      {'subtitle' in exercise && exercise.subtitle ? <p>{exercise.subtitle}</p> : null}
      {exercise.kind === 'mean' ? <div className="ask"><LineText line={exercise.line} size="big" /><Speaker ml={exercise.line.ml} /></div> : null}
      {exercise.kind === 'reply' && exercise.before.length ? (
        <div className="stack">
          {exercise.before.map((turn, index) => (
            <div key={index} className={`bub ${turn.who === 'you' ? 'me' : ''}`}>
              {turn.who === 'them' ? <FaceArt face={exercise.face} /> : null}
              <div><LineText line={turn} /><span className="dim">{turn.en}</span></div>
            </div>
          ))}
        </div>
      ) : null}
      <div className="opts">
        {exercise.options.map((option, index) => (
          <button key={option.ml} className={`opt ${isDone && option.isRight ? 'ok' : isDone && index === picked ? 'no' : ''}`} disabled={isDone} onClick={() => onPick(index)}>
            <kbd>{index + 1}</kbd>{' '}
            {exercise.kind === 'mean' ? <b className="big-text">{option.en}</b> : <><LineText line={option} />{isDone && option.en ? <span>{option.en}</span> : null}</>}
          </button>
        ))}
      </div>
    </>
  );
}
