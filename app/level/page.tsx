'use client';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { TopBar } from '@/components/TopBar';
import { useCourse } from '@/lib/currentCourse';
import { changeProgress } from '@/lib/progress';

export default function LevelPage() {
  const { language } = useCourse();
  return (
    <main className="pg narrow">
      <TopBar title="Where are you now?" backTo="/" />
      <div className="g2">
        <Link className="card" href="/learn" onClick={() => changeProgress((progress) => ({ ...progress, startModule: 1 }))}>
          <h2>I&apos;m a complete beginner</h2>
          <p>Start with what you need on your first day in {language.city}.</p>
          <span className="go">Start learning <Icon name="go" /></span>
        </Link>
        <Link className="card" href="/check">
          <h2>I learnt it from books</h2>
          <p>I know words but freeze when I talk. Tap through six questions and skip what you know.</p>
          <span className="go">Take the check <Icon name="go" /></span>
        </Link>
      </div>
    </main>
  );
}
