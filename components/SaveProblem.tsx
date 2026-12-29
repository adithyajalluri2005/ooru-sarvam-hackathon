'use client';
import { useProgress } from '@/lib/progress';

/** Says so when this browser can't save, instead of losing progress quietly. */
export function SaveProblem() {
  const { problem } = useProgress();
  return problem ? <p className="msg bad flat" role="alert">{problem}</p> : null;
}
