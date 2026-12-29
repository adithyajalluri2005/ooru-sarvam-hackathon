// Loads the course of the chosen language, and only that one. All five together are too big for a phone.
import { createContext, useContext } from 'react';
import { makeCourse, type Course, type CourseFile } from './course.ts';
import type { LanguageCode } from './languages.ts';

const files: Record<LanguageCode, () => Promise<{ default: unknown }>> = {
  ml: () => import('../course/malayalam.json'),
  te: () => import('../course/telugu.json'),
  ta: () => import('../course/tamil.json'),
  kn: () => import('../course/kannada.json'),
  hi: () => import('../course/hindi.json'),
};
const loaded = new Map<LanguageCode, Promise<Course>>();

export function loadCourse(code: LanguageCode): Promise<Course> {
  const before = loaded.get(code);
  if (before) return before;
  const course = files[code]().then((file) => makeCourse(file.default as CourseFile));
  loaded.set(code, course);
  // A failed download may be tried again.
  course.catch(() => loaded.delete(code));
  return course;
}

export const CourseContext = createContext<Course | null>(null);

/** The course on the screen. Only works inside CourseGate, which waits until it's there. */
export function useCourse(): Course {
  const course = useContext(CourseContext);
  if (!course) throw new Error('This screen is outside CourseGate');
  return course;
}
