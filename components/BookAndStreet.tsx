'use client';
import { useContext } from 'react';
import { CourseContext } from '@/lib/currentCourse';
import { LineText } from './LineText';
import { Speaker } from './Speaker';

/** What DesiLingo is about, in one line: how a book says it, and how people do. */
const example = '4.1';

export function BookAndStreet() {
  // The first page shows before its course has loaded.
  const course = useContext(CourseContext);
  const line = course?.lineById(example);
  if (!course || !line?.textbook) return null;
  return (
    <section className="versus" aria-label="The book and the street">
      <h2>“{line.en}”</h2>
      <div className="g2">
        <div className="card book"><h3>The book says</h3><LineText line={line.textbook} size="big" /></div>
        <div className="card street"><h3>{course.language.city} says</h3><LineText line={line} size="big" /><Speaker ml={line.ml} /></div>
      </div>
    </section>
  );
}
