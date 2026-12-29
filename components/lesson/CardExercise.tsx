import { LineText } from '@/components/LineText';
import { Speaker } from '@/components/Speaker';
import type { CourseLine } from '@/lib/course';
import { useCourse } from '@/lib/currentCourse';
import { LessonMic } from './LessonMic';

export function CardExercise({ line }: { line: CourseLine }) {
  const { textbook } = line;
  const { code } = useCourse().language;
  return (
    <>
      <h1>{line.en}</h1>
      <div className="ask">
        <LineText line={line} size="big" />
        <Speaker ml={line.ml} />
        <p>{line.note}</p>
        {line.kind === 'hear' ? <p className="dim">You&apos;ll hear this one. You don&apos;t have to say it.</p> : null}
        {line.kind === 'say' && textbook && textbook.ml !== line.ml ? <p className="dim">In a book: {textbook.ro} · <span lang={code}>{textbook.ml}</span></p> : null}
      </div>
      {line.kind === 'say' ? <LessonMic line={line} /> : null}
    </>
  );
}
