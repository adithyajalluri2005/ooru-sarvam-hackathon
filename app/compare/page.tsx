import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { CompareScreen } from '@/components/CompareScreen';
import { isOwnLaptop } from '@/lib/server/route';

export const metadata: Metadata = { title: 'Compare the AIs', robots: 'noindex' };

/** For us only: it opens on the laptop that runs the app, and nowhere else. */
export default async function ComparePage() {
  if (!isOwnLaptop((await headers()).get('host'))) notFound();
  return <CompareScreen />;
}
