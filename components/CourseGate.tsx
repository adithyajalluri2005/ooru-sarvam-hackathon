'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import type { Course } from '@/lib/course';
import { CourseContext, loadCourse } from '@/lib/currentCourse';
import { useLanguage } from '@/lib/languageChoice';
import { ScreenState } from './ScreenState';

/** Every screen needs the course, so this waits for it. The first page shows at once, and gets the course when it's there. */
export function CourseGate({ children }: { children: ReactNode }) {
  const isLanding = usePathname() === '/';
  const code = useLanguage();
  const [course, setCourse] = useState<Course | null>(null);
  const [failedCode, setFailedCode] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let isGone = false;
    loadCourse(code).then((loaded) => {
      if (!isGone) setCourse(loaded);
    }, (error: unknown) => {
      console.warn('The course did not load', error);
      if (!isGone) setFailedCode(code);
    });
    return () => { isGone = true; };
  }, [code, tries]);

  const ready = course?.language.code === code ? course : null;
  if (ready || isLanding) return <CourseContext.Provider value={ready}>{children}</CourseContext.Provider>;
  return (
    <main className="pg">
      {failedCode === code
        ? <ScreenState kind="failed" title="The lessons didn't load" text="Check your internet, then try again." action={<button className="btn" onClick={() => { setFailedCode(null); setTries(tries + 1); }}>Try again</button>} />
        : <ScreenState kind="loading" />}
    </main>
  );
}
