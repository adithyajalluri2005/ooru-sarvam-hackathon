'use client';
import { useCourse } from '@/lib/currentCourse';

// Every line of the language is shown by this component: in English letters first, then in its own script.
type Props = { line: { ml: string; ro: string }; size?: 'normal' | 'big' };

export function LineText({ line, size = 'normal' }: Props) {
  const { code } = useCourse().language;
  return (
    <span className={`two ${size === 'big' ? 't2' : 't1'}`}>
      <b lang={`${code}-Latn`}>{line.ro || line.ml}</b>
      {line.ro && line.ro !== line.ml ? <b className="own" lang={code}>{line.ml}</b> : null}
    </span>
  );
}
